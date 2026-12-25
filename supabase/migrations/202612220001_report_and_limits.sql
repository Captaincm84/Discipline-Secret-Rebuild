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
      'planValue',(select coalesce(sum(v.amount),0) from (select user_id,max(case plan when 'Pro' then 299 when 'Elite' then 599 else 0 end) amount from public.memberships where starts_at>=m and starts_at<m+interval '1 month' and status in ('active','expired','cancelled','past_due') group by user_id) v),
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

create or replace function private_mt5_ai.claim_ai_analysis()
returns boolean language plpgsql security definer set search_path = '' as $$
declare permitted boolean;
begin
  if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return false; end if;
  insert into private_mt5_ai.ai_analysis_usage as usage(user_id, requested_at, utc_day, calls)
  values(auth.uid(), now(), (now() at time zone 'UTC')::date, 1)
  on conflict(user_id) do update set
    requested_at = excluded.requested_at,
    calls = case when usage.utc_day = excluded.utc_day
      then usage.calls + 1 else 1 end,
    utc_day = excluded.utc_day
  where usage.requested_at <= now() - interval '30 seconds'
    and (usage.utc_day <> excluded.utc_day or usage.calls < 1)
  returning true into permitted;
  return coalesce(permitted, false);
end;
$$;
