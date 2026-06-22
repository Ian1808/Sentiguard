-- Run this in SQL Editor on your EXISTING Supabase project
-- (adds account blocking support without touching existing data)

alter table public.users
  add column if not exists is_blocked boolean default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text;

NOTIFY pgrst, 'reload schema';
