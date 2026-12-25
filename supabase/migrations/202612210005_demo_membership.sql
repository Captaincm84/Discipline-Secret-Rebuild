-- Demo checkout is intentionally free and limited to one 30-day period per account.
-- Existing paid or manually granted memberships are not overwritten.
drop function if exists public.confirm_razorpay_membership(text,text);
create unique index if not exists memberships_demo_user_uidx
  on public.memberships(user_id) where provider_reference='demo_membership_v1';
create schema if not exists private_demo_membership;
revoke all on schema private_demo_membership from public, anon, authenticated;
grant usage on schema private_demo_membership to authenticated;
create or replace function private_demo_membership.activate(p_plan text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); existing public.memberships%rowtype; demo public.memberships%rowtype;
begin
  if uid is null or not exists (select 1 from auth.users where id=uid and email_confirmed_at is not null) then
    raise exception 'Sign in with a verified email first' using errcode='42501';
  end if;
  if p_plan is null or p_plan not in ('Pro','Elite') then raise exception 'Choose Pro or Elite'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select * into existing from public.memberships
    where user_id=uid and status='active' and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())
      and (plan='Elite' or plan=p_plan)
    order by case plan when 'Elite' then 0 else 1 end,created_at desc limit 1;
  if found then return jsonb_build_object('plan',existing.plan,'endsAt',existing.ends_at,'demo',coalesce(existing.provider_reference='demo_membership_v1',false)); end if;
  select * into demo from public.memberships where user_id=uid and provider_reference='demo_membership_v1' for update;
  if found then
    if demo.status<>'active' or demo.ends_at is null or demo.ends_at<=now() then
      raise exception 'Your 30-day demo has ended. No additional demo period is available.';
    end if;
    update public.memberships set plan='Elite',updated_at=now() where id=demo.id and p_plan='Elite' returning * into demo;
  else
    insert into public.memberships(user_id,plan,status,starts_at,ends_at,provider_reference)
      values(uid,p_plan,'active',now(),now()+interval '30 days','demo_membership_v1') returning * into demo;
  end if;
  return jsonb_build_object('plan',demo.plan,'endsAt',demo.ends_at,'demo',true);
end;
$$;
revoke all on function private_demo_membership.activate(text) from public, anon, authenticated;
grant execute on function private_demo_membership.activate(text) to authenticated;
create or replace function public.activate_demo_membership(p_plan text)
returns jsonb language sql security invoker set search_path='' as $$
  select private_demo_membership.activate(p_plan);
$$;
revoke all on function public.activate_demo_membership(text) from public, anon, authenticated;
grant execute on function public.activate_demo_membership(text) to authenticated;
