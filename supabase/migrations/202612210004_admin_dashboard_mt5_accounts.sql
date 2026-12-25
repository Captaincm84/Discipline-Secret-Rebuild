-- MT5 bridge IDs are already account-login:server:position. Derive an exact
-- account partition for both old history and future connector uploads.
alter table public.trades add column if not exists mt5_account_label text
  generated always as (case when source = 'mt5_bridge' and external_id ~ '^[0-9]+:.+:[0-9]+$'
    then regexp_replace(external_id, ':[0-9]+$', '') else null end) stored;
create index if not exists trades_mt5_account_closed_at_idx
  on public.trades(user_id, mt5_account_label, closed_at desc, id)
  where source = 'mt5_bridge' and closed_at is not null;

-- The designated verified account is the only admin; stale app_metadata is
-- deliberately ignored. Existing RLS policies continue to use is_admin().
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from auth.users u where u.id = auth.uid()
      and lower(u.email) = 'chetan.visualwork@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;

create schema if not exists private_admin_dashboard;
revoke all on schema private_admin_dashboard from public, anon, authenticated;
grant usage on schema private_admin_dashboard to authenticated;
create or replace function private_admin_dashboard.summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  with active_members as (
    select distinct on (user_id) user_id, plan, ends_at
    from public.memberships where status='active'
      and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
    order by user_id, created_at desc, id
  ), months as (
    select generate_series(date_trunc('month',now())-interval '5 months',date_trunc('month',now()),interval '1 month') as m
  )
  select jsonb_build_object(
    'activeMembers',(select count(*) from active_members),
    'newSignups',(select count(*) from auth.users where created_at >= now()-interval '30 days'),
    'failedPayments',(select count(*) from public.payments where status='failed'),
    'pendingPayments',(select count(*) from public.payments where status='pending'),
    'tiers',(select coalesce(jsonb_agg(jsonb_build_object('plan',p.plan,'members',p.n)),'[]'::jsonb) from
      (select plan,count(*) n from active_members group by plan) p),
    'growth',(select jsonb_agg(jsonb_build_object('month',to_char(m,'Mon YYYY'),
      'newMemberships',(select count(*) from public.memberships where starts_at>=m and starts_at<m+interval '1 month' and status in ('active','expired','cancelled','past_due')),
      'revenue',(select coalesce(sum(amount),0) from public.payments where status='succeeded' and currency='INR' and created_at>=m and created_at<m+interval '1 month')) order by m) from months),
    'expiringSoon',(select count(*) from active_members where ends_at<=now()+interval '7 days'),
    'pastDue',(select count(*) from public.memberships where status='past_due'),
    'pendingMemberships',(select count(*) from public.memberships where status='pending'),
    'transactions',(select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc),'[]'::jsonb) from
      (select id,amount,currency,status,created_at from public.payments order by created_at desc limit 30) p),
    'activity',(select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) from
      (select created_at,'New signup'::text as event from auth.users
       union all select created_at,'Membership created: '||plan from public.memberships
       order by created_at desc limit 20) a)
  ) into result;
  return result;
end;
$$;
revoke all on function private_admin_dashboard.summary() from public, anon, authenticated;
grant execute on function private_admin_dashboard.summary() to authenticated;
create or replace function public.admin_dashboard_summary()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private_admin_dashboard.summary();
$$;
revoke all on function public.admin_dashboard_summary() from public, anon, authenticated;
grant execute on function public.admin_dashboard_summary() to authenticated;
