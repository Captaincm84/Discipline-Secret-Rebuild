create schema if not exists private_tracker;
revoke all on schema private_tracker from public,anon;
grant usage on schema private_tracker to authenticated;

create table private_tracker.trials (
 user_id uuid primary key references auth.users(id) on delete cascade,
 started_at timestamptz not null default clock_timestamp()
);
alter table private_tracker.trials enable row level security;
revoke all on private_tracker.trials from public,anon,authenticated;

create function private_tracker.has_paid_membership(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from public.memberships m join public.payments p on p.membership_id=m.id and p.user_id=m.user_id
  where m.user_id=p_user and m.plan in ('Pro','Elite') and m.status='active'
   and (m.starts_at is null or m.starts_at<=now()) and (m.ends_at is null or m.ends_at>now())
   and p.status='succeeded' and p.amount>0
 );
$$;
revoke all on function private_tracker.has_paid_membership(uuid) from public,anon,authenticated;

create function private_tracker.daily_tracker_access(p_start boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); started timestamptz; expires timestamptz; checked_at timestamptz:=clock_timestamp();
begin
 if uid is null then raise exception 'Sign in to use Daily Tracker' using errcode='42501'; end if;
 if private_tracker.has_paid_membership(uid) then
  return jsonb_build_object('allowed',true,'paid',true,'startedAt',null,'expiresAt',null,'serverNow',checked_at,'trialDays',5);
 end if;
 if coalesce(p_start,false) then
  insert into private_tracker.trials(user_id) values(uid) on conflict(user_id) do nothing;
 end if;
 select started_at into started from private_tracker.trials where user_id=uid;
 expires:=started+interval '120 hours';
 return jsonb_build_object('allowed',coalesce(checked_at<expires,false),'paid',false,'startedAt',started,'expiresAt',expires,'serverNow',checked_at,'trialDays',5);
end;
$$;
revoke all on function private_tracker.daily_tracker_access(boolean) from public,anon;
grant execute on function private_tracker.daily_tracker_access(boolean) to authenticated;

create function public.daily_tracker_access(p_start boolean default false)
returns jsonb language sql security invoker set search_path='' as $$
 select private_tracker.daily_tracker_access(p_start);
$$;
revoke all on function public.daily_tracker_access(boolean) from public,anon;
grant execute on function public.daily_tracker_access(boolean) to authenticated;

create function private_tracker.guard_tracker_write()
returns trigger language plpgsql security definer set search_path='' as $$
declare field text; setting text; before_doc jsonb; after_doc jsonb; changed boolean:=false; started timestamptz;
begin
 -- Service-side maintenance retains its existing access; authenticated writes are checked below.
 if auth.uid() is null then return new; end if;
 for setting in select unnest(array['journal_preferences','preferences']) loop
  before_doc:=case when tg_op='INSERT' then '{}'::jsonb else coalesce(to_jsonb(old)->setting,'{}'::jsonb) end;
  after_doc:=coalesce(to_jsonb(new)->setting,'{}'::jsonb);
  foreach field in array array['tasks','habits','water','exercise','exerciseActivities','dailyStrategies'] loop
   if coalesce(before_doc#>array['disciplineWorkspace',field],'null'::jsonb) is distinct from coalesce(after_doc#>array['disciplineWorkspace',field],'null'::jsonb) then changed:=true; end if;
  end loop;
 end loop;
 if not changed then return new; end if;
 if new.user_id<>auth.uid() and not public.is_admin() then raise exception 'Account access denied' using errcode='42501'; end if;
 if private_tracker.has_paid_membership(new.user_id) then return new; end if;
 -- Older clients start the same trial at their first tracker write.
 insert into private_tracker.trials(user_id) values(new.user_id) on conflict(user_id) do nothing;
 select started_at into started from private_tracker.trials where user_id=new.user_id;
 if clock_timestamp()>=started+interval '120 hours' then
  raise exception 'Your 5-day Daily Tracker free trial has ended. Choose a paid plan to continue.' using errcode='42501';
 end if;
 return new;
end;
$$;
revoke all on function private_tracker.guard_tracker_write() from public,anon,authenticated;
create trigger enforce_daily_tracker_trial before insert or update of journal_preferences,preferences on public.user_settings
 for each row execute function private_tracker.guard_tracker_write();
