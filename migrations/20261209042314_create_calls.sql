-- Calls that a signed-in user chose to save. Nothing is stored unless they press Save.
create table public.calls (
  id          bigint generated always as identity primary key,
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  office_lang text not null check (office_lang in ('en', 'fr')),
  turns       jsonb not null check (
    jsonb_typeof(turns) = 'array'
    and jsonb_array_length(turns) between 1 and 200
    and octet_length(turns::text) <= 200000
  ),
  created_at  timestamptz not null default now()
);

create index calls_owner_idx on public.calls (owner_id, created_at desc);

alter table public.calls enable row level security;

create policy "calls_select_own" on public.calls for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "calls_insert_own" on public.calls for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "calls_delete_own" on public.calls for delete
  to authenticated using ((select auth.uid()) = owner_id);

-- Signed-out visitors get no grant at all. Saved calls cannot be edited.
grant select, insert, delete on public.calls to authenticated;
