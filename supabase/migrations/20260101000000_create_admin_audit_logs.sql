-- ============================================================================
-- HesabYar Admin: Audit Log Table & Strict RLS Security
-- Run this migration inside your Supabase SQL Editor or via Supabase CLI.
-- ============================================================================

create table if not exists public.admin_audit_logs (
  id bigserial primary key,
  admin_email text not null,
  action text not null,
  target_user_id uuid null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes for fast filtering in the Admin Audit Logs view
create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs (created_at desc);

create index if not exists idx_admin_audit_logs_target_user_id
  on public.admin_audit_logs (target_user_id);

create index if not exists idx_admin_audit_logs_action
  on public.admin_audit_logs (action);

create index if not exists idx_admin_audit_logs_admin_email
  on public.admin_audit_logs (lower(admin_email));

-- Enable Row Level Security and block all direct client access.
-- Only the server-side Supabase Service Role key can read/write this table.
alter table public.admin_audit_logs enable row level security;

revoke all on table public.admin_audit_logs from anon, authenticated, public;
revoke all on sequence public.admin_audit_logs_id_seq from anon, authenticated, public;

grant select, insert on table public.admin_audit_logs to service_role;
grant usage, select on sequence public.admin_audit_logs_id_seq to service_role;

-- Explicit defense-in-depth policy (service_role bypasses RLS automatically)
drop policy if exists "deny_all_direct_access_admin_audit_logs" on public.admin_audit_logs;
create policy "deny_all_direct_access_admin_audit_logs"
  on public.admin_audit_logs
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.admin_audit_logs is
  'Server-only audit trail for administrative and support actions in HesabYar Admin.';
