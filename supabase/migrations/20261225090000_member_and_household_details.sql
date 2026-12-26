-- Advisor feedback: more relations, a date of birth, and a household address.

-- Before 'other', so the catch-all stays last wherever the enum's own order shows.
alter type public.member_relation add value 'brother' before 'other';
alter type public.member_relation add value 'sister' before 'other';
alter type public.member_relation add value 'grandfather' before 'other';
alter type public.member_relation add value 'grandmother' before 'other';
alter type public.member_relation add value 'grandson' before 'other';
alter type public.member_relation add value 'granddaughter' before 'other';
alter type public.member_relation add value 'father_in_law' before 'other';
alter type public.member_relation add value 'mother_in_law' before 'other';
alter type public.member_relation add value 'brother_in_law' before 'other';
alter type public.member_relation add value 'sister_in_law' before 'other';
alter type public.member_relation add value 'son_in_law' before 'other';
alter type public.member_relation add value 'daughter_in_law' before 'other';

alter table public.family_members add column date_of_birth date;
alter table public.families add column address text;

comment on column public.family_members.date_of_birth is
  'Optional. Age is always derived from this, never stored.';
comment on column public.families.address is
  'Optional postal address of the household, as one line of free text.';
