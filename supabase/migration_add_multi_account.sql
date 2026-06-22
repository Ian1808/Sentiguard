-- Run this in SQL Editor on your EXISTING Supabase project
-- (adds multi-account linking support without touching existing data)

create table if not exists public.linked_accounts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.users(id) on delete cascade,
  linked_user_id  uuid not null references public.users(id) on delete cascade,
  created_at      timestamptz default now(),
  unique (owner_id, linked_user_id)
);
create index if not exists idx_linked_accounts_owner on public.linked_accounts(owner_id);

alter table public.linked_accounts enable row level security;

create policy "service role full access linked_accounts"
  on public.linked_accounts for all
  using (true) with check (true);

NOTIFY pgrst, 'reload schema';
