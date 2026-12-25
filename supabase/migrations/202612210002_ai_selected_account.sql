-- Allow selected existing website accounts without giving them general admin rights.
create table if not exists private_mt5_ai.allowed_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private_mt5_ai.allowed_users enable row level security;
revoke all on private_mt5_ai.allowed_users from public, anon, authenticated;
create or replace function private_mt5_ai.can_use_ai_analysis()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    public.is_admin() or exists(select 1 from private_mt5_ai.allowed_users where user_id = auth.uid())
  );
$$;
revoke all on function private_mt5_ai.can_use_ai_analysis() from public, anon, authenticated;
grant execute on function private_mt5_ai.can_use_ai_analysis() to authenticated;
create or replace function public.can_use_ai_analysis()
returns boolean language sql stable security invoker set search_path = '' as $$
  select private_mt5_ai.can_use_ai_analysis();
$$;
revoke all on function public.can_use_ai_analysis() from public, anon, authenticated;
grant execute on function public.can_use_ai_analysis() to authenticated;
create or replace function private_mt5_ai.claim_ai_analysis()
returns boolean language plpgsql security definer set search_path = '' as $$
declare permitted boolean;
begin
  if not private_mt5_ai.can_use_ai_analysis() then return false; end if;
  insert into private_mt5_ai.ai_analysis_usage as usage(user_id, requested_at, utc_day, calls)
  values(auth.uid(), now(), (now() at time zone 'UTC')::date, 1)
  on conflict(user_id) do update set
    requested_at = excluded.requested_at,
    calls = case when usage.utc_day = excluded.utc_day
      then usage.calls + 1 else 1 end,
    utc_day = excluded.utc_day
  where usage.requested_at <= now() - interval '30 seconds'
    and (usage.utc_day <> excluded.utc_day or usage.calls < 30)
  returning true into permitted;
  return coalesce(permitted, false);
end;
$$;
