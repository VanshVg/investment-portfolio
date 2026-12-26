-- Advisor feedback: articles and videos that explain each kind of policy, kept
-- by the advisor himself so a new link needs no release. Nothing here belongs
-- to a client, so unlike families and holdings a deleted link is simply gone.
create table public.learning_links (
  id         uuid primary key default gen_random_uuid(),
  topic      text not null,
  title      text not null,
  url        text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_links_topic_known check (topic in (
    'life_insurance', 'health_insurance', 'other_insurance', 'mutual_fund', 'fixed_income', 'demat'
  )),
  -- The address becomes a link on the page, so a javascript: one must never
  -- be stored, whichever path writes it.
  constraint learning_links_url_is_web check (url ~* '^https?://')
);

create trigger learning_links_touch_updated_at
  before update on public.learning_links
  for each row execute function public.touch_updated_at();

alter table public.learning_links enable row level security;

create policy learning_links_admin_all on public.learning_links
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
