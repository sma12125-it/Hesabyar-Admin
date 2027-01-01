-- ============================================================================
-- HesabYar Admin: Runtime Settings Table & Strict RLS Security
-- Run this migration inside your Supabase SQL Editor or via Supabase CLI.
-- ============================================================================

create table if not exists public.admin_settings (
  id smallint primary key default 1 check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Enable Row Level Security and block all direct client access.
-- Only the server-side Supabase Service Role key can read/write this table.
alter table public.admin_settings enable row level security;

revoke all on table public.admin_settings from public, anon, authenticated;

grant select, insert, update on table public.admin_settings to service_role;

-- Explicit defense-in-depth policy (service_role bypasses RLS automatically)
drop policy if exists "deny_all_direct_access_admin_settings" on public.admin_settings;
create policy "deny_all_direct_access_admin_settings"
  on public.admin_settings
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.admin_settings is
  'Server-only single-row runtime settings for HesabYar Admin. Secrets such as SMTP passwords are stored encrypted.';
