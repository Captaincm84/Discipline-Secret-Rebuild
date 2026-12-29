-- Safe to run on the hosted project: this transaction is explicitly read-only.
begin read only;
do $$
begin
 if has_table_privilege('authenticated','private_tracker.trials','UPDATE') then raise exception 'Clients can reset trial dates'; end if;
 if has_table_privilege('authenticated','private_tracker.trials','INSERT') then raise exception 'Clients can forge trial dates'; end if;
 if has_function_privilege('anon','public.daily_tracker_access(boolean)','EXECUTE') then raise exception 'Anonymous trial RPC access'; end if;
 if not has_function_privilege('authenticated','public.daily_tracker_access(boolean)','EXECUTE') then raise exception 'Missing signed-in trial RPC'; end if;
 if not exists(select 1 from pg_trigger where tgname='enforce_daily_tracker_trial' and tgrelid='public.user_settings'::regclass and tgenabled='O') then raise exception 'Tracker write guard missing'; end if;
 if exists(select 1 from public.memberships m where m.provider_reference='demo_membership_v1' and not exists(select 1 from public.payments p where p.membership_id=m.id and p.user_id=m.user_id and p.status='succeeded' and p.amount>0) and private_tracker.has_paid_membership(m.user_id)) then raise exception 'Unpaid demo membership bypasses trial'; end if;
end $$;
select 'passed: trial ownership permissions, anonymous denial, installed write guard and unpaid demo exclusion; no account data modified' as result;
rollback;
