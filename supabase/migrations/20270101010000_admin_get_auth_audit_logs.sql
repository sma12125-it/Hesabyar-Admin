-- ============================================================================
-- HesabYar Admin: service-role-only reader for auth.audit_log_entries
-- Run this in the Supabase SQL Editor or via the Supabase CLI.
-- The admin API calls this RPC optionally and continues if it is not installed.
-- ============================================================================

create or replace function public.admin_get_auth_audit_logs(p_limit integer default 200)
returns table (
  id uuid,
  created_at timestamptz,
  action text,
  user_id text,
  email text,
  payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  safe_limit integer := greatest(1, least(coalesce(p_limit, 200), 1000));
begin
  return query
  select
    e.id,
    e.created_at,
    coalesce(
      nullif(e.payload->>'action', ''),
      nullif(e.payload->>'type', ''),
      'unknown'
    ) as action,
    coalesce(
      nullif(e.payload->>'actor_id', ''),
      nullif(e.payload->>'user_id', ''),
      nullif(e.payload->'traits'->>'user_id', '')
    ) as user_id,
    coalesce(
      nullif(e.payload->>'actor_username', ''),
      nullif(e.payload->>'user_email', ''),
      nullif(e.payload->>'email', ''),
      nullif(e.payload->'traits'->>'user_email', '')
    ) as email,
    e.payload
  from auth.audit_log_entries e
  order by e.created_at desc
  limit safe_limit;
end;
$$;

revoke all on function public.admin_get_auth_audit_logs(integer) from public, anon, authenticated;
grant execute on function public.admin_get_auth_audit_logs(integer) to service_role;

comment on function public.admin_get_auth_audit_logs(integer) is
  'Service-role-only reader for Supabase Auth audit events used by HesabYar Admin user activity.';
