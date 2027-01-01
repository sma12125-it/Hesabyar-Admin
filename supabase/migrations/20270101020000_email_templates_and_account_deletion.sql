-- ============================================================================
-- HesabYar Admin: Email templates column + account deletion tokens
-- Idempotent. Safe to run more than once in the Supabase SQL Editor.
-- ============================================================================

-- Persist the structured email template manager on the existing settings row.
-- Older deployments keep working from the JSON `settings` blob and the legacy
-- password-reset fields until this column exists.
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'admin_settings'
  ) then
    alter table public.admin_settings
      add column if not exists email_templates jsonb not null default '[]'::jsonb;

    comment on column public.admin_settings.email_templates is
      'Structured email templates for HesabYar Admin (password reset, account deletion, and custom templates).';
  end if;
end $$;

-- Single-use, hashed tokens for self-service account deletion links.
create table if not exists public.account_deletion_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text
);

create index if not exists idx_account_deletion_tokens_user_id
  on public.account_deletion_tokens (user_id);

create index if not exists idx_account_deletion_tokens_expires_at
  on public.account_deletion_tokens (expires_at);

alter table public.account_deletion_tokens enable row level security;

revoke all on table public.account_deletion_tokens from public, anon, authenticated;

grant select, insert, update, delete on table public.account_deletion_tokens to service_role;

drop policy if exists "deny_all_direct_access_account_deletion_tokens" on public.account_deletion_tokens;
create policy "deny_all_direct_access_account_deletion_tokens"
  on public.account_deletion_tokens
  for all
  to anon, authenticated
  using (false)
  with check (false);

comment on table public.account_deletion_tokens is
  'Server-only single-use hashed tokens for HesabYar self-service account deletion links.';
