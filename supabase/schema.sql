-- SentiGuard Supabase schema
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New Query)

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id                    uuid primary key default gen_random_uuid(),
  email                 text unique not null,
  name                  text,
  picture               text,
  mode                  text,                 -- 'user' (gmail) | 'guest' | 'imap'
  is_guest              boolean default false,

  -- Google OAuth (encrypted at the application layer before insert)
  google_access_token   text,
  google_refresh_token  text,
  google_token_expiry    timestamptz,

  -- IMAP credentials (encrypted at the application layer before insert)
  imap_host             text,
  imap_port             integer,
  imap_password_enc     text,

  -- Microsoft OAuth (Outlook/Hotmail/Live) — encrypted before insert
  ms_access_token       text,
  ms_refresh_token      text,
  ms_token_expiry       timestamptz,

  created_at            timestamptz default now(),
  updated_at            timestamptz default now(),

  -- Admin moderation: temporary block instead of permanent deletion
  is_blocked            boolean default false,
  blocked_at            timestamptz,
  blocked_reason        text
);

create table if not exists public.scan_history (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  email_id    text,                 -- gmail/imap message id, may be null for pasted text
  result      jsonb not null,       -- full analysis payload (risk_score, explanation, url_results, etc.)
  created_at  timestamptz default now()
);

create index if not exists idx_scan_history_user_id on public.scan_history(user_id);
create index if not exists idx_scan_history_email_id on public.scan_history(email_id);
create index if not exists idx_users_email on public.users(email);

-- Multi-account: lets one person link several Gmail/Outlook/IMAP accounts
-- and switch between them. `owner_id` is the anchor identity (whichever
-- account they first ever logged in with); `linked_user_id` points to an
-- additional account row in `users` that belongs to that same person.
create table if not exists public.linked_accounts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.users(id) on delete cascade,
  linked_user_id  uuid not null references public.users(id) on delete cascade,
  created_at      timestamptz default now(),
  unique (owner_id, linked_user_id)
);
create index if not exists idx_linked_accounts_owner on public.linked_accounts(owner_id);

-- Row Level Security
-- The backend talks to Supabase using the service_role key (server-to-server),
-- which bypasses RLS entirely. RLS below only matters if you ever let the
-- frontend hit Supabase directly with the anon key — harmless to enable now.
alter table public.users enable row level security;
alter table public.scan_history enable row level security;
alter table public.linked_accounts enable row level security;

create policy "service role full access users"
  on public.users for all
  using (true) with check (true);

create policy "service role full access scan_history"
  on public.scan_history for all
  using (true) with check (true);

create policy "service role full access linked_accounts"
  on public.linked_accounts for all
  using (true) with check (true);
