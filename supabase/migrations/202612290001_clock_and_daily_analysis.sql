-- Preserve raw MT5 timestamps and store the verified correction separately.
alter table public.api_connections add column if not exists broker_time_offset_seconds integer not null default 0;
alter table public.trades add column if not exists broker_time_offset_seconds integer;
-- Confirmed with five live Market Watch quotes on the connected FundingPips server.
update public.api_connections set broker_time_offset_seconds=7200 where provider='MT5' and mt5_server='FundingPips-SIM1';
update public.trades t set broker_time_offset_seconds=a.broker_time_offset_seconds from public.api_connections a
where t.user_id=a.user_id and t.mt5_account_label=a.account_label and t.source='mt5_bridge' and t.broker_time_offset_seconds is null;
create or replace function public.capture_mt5_clock_offset() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.source='mt5_bridge' then
  if TG_OP='UPDATE' and old.broker_time_offset_seconds is not null then
   new.broker_time_offset_seconds=old.broker_time_offset_seconds;
  else
   new.broker_time_offset_seconds=coalesce(new.broker_time_offset_seconds,(select a.broker_time_offset_seconds from public.api_connections a where a.user_id=new.user_id and a.provider='MT5' and a.account_label=new.mt5_account_label limit 1),0);
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists capture_mt5_clock_offset on public.trades;
create trigger capture_mt5_clock_offset before insert or update on public.trades for each row execute function public.capture_mt5_clock_offset();
create or replace function private_mt5_ai.claim_ai_analysis()
returns boolean language plpgsql security definer set search_path='' as $$
declare permitted boolean;
begin
 if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return false; end if;
 insert into private_mt5_ai.ai_analysis_usage as usage(user_id,requested_at,utc_day,calls)
 values(auth.uid(),now(),(now() at time zone 'Asia/Kolkata')::date,1)
 on conflict(user_id) do update set requested_at=excluded.requested_at,utc_day=excluded.utc_day,calls=1
 where (usage.requested_at at time zone 'Asia/Kolkata')::date < (now() at time zone 'Asia/Kolkata')::date
 returning true into permitted;
 return coalesce(permitted,false);
end; $$;
create or replace function private_mt5_ai.read_analysis_cache(p_account uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cached jsonb; next_at timestamptz;
begin
 if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return null; end if;
 if not exists(select 1 from public.api_connections where id=p_account and user_id=auth.uid() and provider='MT5') then return null; end if;
 select result||jsonb_build_object('generatedAt',generated_at) into cached from private_mt5_ai.analysis_cache where user_id=auth.uid() and account_id=p_account;
 select ((requested_at at time zone 'Asia/Kolkata')::date+1)::timestamp at time zone 'Asia/Kolkata' into next_at from private_mt5_ai.ai_analysis_usage where user_id=auth.uid();
 return jsonb_build_object('result',cached,'nextAt',next_at);
end; $$;
