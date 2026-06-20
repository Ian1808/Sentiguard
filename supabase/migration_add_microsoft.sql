-- Run this in SQL Editor on your EXISTING Supabase project
-- (adds Microsoft/Outlook OAuth support without touching existing data)

alter table public.users
  add column if not exists ms_access_token  text,
  add column if not exists ms_refresh_token text,
  add column if not exists ms_token_expiry  timestamptz;

NOTIFY pgrst, 'reload schema';
