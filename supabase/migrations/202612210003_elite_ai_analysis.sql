-- AI access is derived solely from the current, server-managed Elite membership.
-- No manual allowlist, admin override, JWT plan claim, or browser preview is accepted.
create or replace function private_mt5_ai.can_use_ai_analysis()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid())
      and m.plan = 'Elite'
      and m.status = 'active'
      and (m.starts_at is null or m.starts_at <= now())
      and (m.ends_at is null or m.ends_at > now())
  );
$$;
revoke all on function private_mt5_ai.can_use_ai_analysis() from public, anon, authenticated;
grant execute on function private_mt5_ai.can_use_ai_analysis() to authenticated;

-- The existing public RPC and atomic quota claim both call this predicate.
-- Keep the old allowlist table untouched for migration history; it grants no access.
comment on table private_mt5_ai.allowed_users is 'Deprecated: AI access is exclusively determined by active Elite membership.';
