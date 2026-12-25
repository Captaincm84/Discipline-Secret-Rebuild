-- Read-only connector snapshots, scoped by the existing api_connections RLS.
alter table public.api_connections add column if not exists mt5_snapshot jsonb;
comment on column public.api_connections.mt5_snapshot is
  'Latest limited read-only positions, pending orders and quotes, with observation time. No passwords or broker tokens.';

-- Atomic owner-only OpenRouter budget gate; no direct access to the accounting table.
create schema if not exists private_mt5_ai;
revoke all on schema private_mt5_ai from public, anon, authenticated;
grant usage on schema private_mt5_ai to authenticated;
create table if not exists private_mt5_ai.ai_analysis_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null,
  utc_day date not null,
  calls integer not null check (calls > 0)
);
alter table private_mt5_ai.ai_analysis_usage enable row level security;
revoke all on private_mt5_ai.ai_analysis_usage from anon, authenticated;

create or replace function private_mt5_ai.claim_ai_analysis()
returns boolean language plpgsql security definer set search_path = '' as $$
declare permitted boolean;
begin
  if auth.uid() is null or not public.is_admin() then return false; end if;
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
revoke all on function private_mt5_ai.claim_ai_analysis() from public, anon, authenticated;
grant execute on function private_mt5_ai.claim_ai_analysis() to authenticated;
create or replace function public.claim_ai_analysis()
returns boolean language sql security invoker set search_path = '' as $$
  select private_mt5_ai.claim_ai_analysis();
$$;
revoke all on function public.claim_ai_analysis() from public, anon, authenticated;
grant execute on function public.claim_ai_analysis() to authenticated;
create index if not exists trades_user_mt5_closed_at_idx
  on public.trades(user_id, closed_at desc, id) where source = 'mt5_bridge' and closed_at is not null;
