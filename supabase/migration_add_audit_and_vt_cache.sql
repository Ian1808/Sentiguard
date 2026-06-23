-- Adds: persisted VirusTotal URL cache (survives Render restarts/sleep)
-- and admin action audit log (block/unblock/delete/retrain-trigger).
-- Run in Supabase SQL Editor.

create table if not exists public.url_reputation_cache (
  url_hash    text primary key,        -- sha256(url), avoids storing/indexing arbitrary-length raw URLs as PK
  url         text not null,
  result      jsonb not null,          -- same shape as the in-memory cache entry (malicious/suspicious/harmless/total/status)
  checked_at  timestamptz default now()
);
create index if not exists idx_url_cache_checked_at on public.url_reputation_cache(checked_at);

create table if not exists public.admin_audit_log (
  id            uuid primary key default gen_random_uuid(),
  admin_email   text not null,
  action        text not null,         -- 'block' | 'unblock' | 'delete' | 'retrain_trigger'
  target_user_id uuid,                 -- nullable: retrain_trigger has no target user
  target_email  text,                  -- denormalized snapshot — survives target user being deleted afterward
  details       jsonb,                 -- e.g. { "reason": "..." }
  created_at    timestamptz default now()
);
create index if not exists idx_audit_log_created_at on public.admin_audit_log(created_at desc);

alter table public.url_reputation_cache enable row level security;
alter table public.admin_audit_log enable row level security;

create policy "service role full access url_reputation_cache"
  on public.url_reputation_cache for all
  using (true) with check (true);

create policy "service role full access admin_audit_log"
  on public.admin_audit_log for all
  using (true) with check (true);
