-- Who a holding covers, and for how much. A health policy often names several
-- people; holdings.member_id can name only one.

-- Targets for the composite foreign keys below. id is already each table's
-- primary key, so these cannot fail on existing rows; they exist only so a
-- child row can be tied to a parent and its family at the same time.
alter table public.holdings
  add constraint holdings_family_id_id_key unique (family_id, id);
alter table public.family_members
  add constraint family_members_family_id_id_key unique (family_id, id);

create table public.holding_covered_members (
  id         uuid primary key default gen_random_uuid(),
  holding_id uuid not null,
  family_id  uuid not null,
  member_id  uuid not null,
  amount     numeric(14, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint holding_covered_members_holding_member_key unique (holding_id, member_id),
  -- Both parents must belong to the same family, as a database guarantee.
  constraint holding_covered_members_holding_fkey
    foreign key (family_id, holding_id)
    references public.holdings (family_id, id) on delete cascade,
  constraint holding_covered_members_member_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id) on delete cascade
);

comment on column public.holding_covered_members.amount is
  'Cover for this person; null when the policy does not split it per person.';

create index holding_covered_members_holding_id_idx
  on public.holding_covered_members (holding_id);
create index holding_covered_members_member_id_idx
  on public.holding_covered_members (member_id);

create trigger holding_covered_members_touch_updated_at
  before update on public.holding_covered_members
  for each row execute function public.touch_updated_at();

alter table public.holding_covered_members enable row level security;

create policy holding_covered_members_admin_all on public.holding_covered_members
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Replaces a holding's covered set. The delete and the insert run in one
-- function body, so any failure rolls back both and the old set survives.
-- p_rows: [{"member_id": uuid, "amount": number|null}, ...]. Returns rows written.
create or replace function public.replace_holding_covered_members(
  p_holding_id uuid,
  p_rows jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_count integer;
begin
  -- jsonb_to_recordset yields no rows for NULL or a non-array, which would
  -- let the delete below empty the set. Only an explicit [] may do that.
  if p_rows is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array, got %', coalesce(jsonb_typeof(p_rows), 'null');
  end if;

  select family_id into v_family_id
    from public.holdings
   where id = p_holding_id;
  if v_family_id is null then
    raise exception 'holding % not found', p_holding_id;
  end if;

  delete from public.holding_covered_members
   where holding_id = p_holding_id;

  insert into public.holding_covered_members (holding_id, family_id, member_id, amount)
  select p_holding_id, v_family_id, r.member_id, r.amount
    from jsonb_to_recordset(p_rows) as r(member_id uuid, amount numeric);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.replace_holding_covered_members(uuid, jsonb) from public, anon;
grant execute on function public.replace_holding_covered_members(uuid, jsonb) to authenticated;
