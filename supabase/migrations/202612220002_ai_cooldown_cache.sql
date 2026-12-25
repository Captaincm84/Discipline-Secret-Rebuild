create or replace function private_mt5_ai.claim_ai_analysis()
returns boolean language plpgsql security definer set search_path = '' as $$
declare permitted boolean;
begin
  if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return false; end if;
  insert into private_mt5_ai.ai_analysis_usage as usage(user_id, requested_at, utc_day, calls)
  values(auth.uid(), now(), (now() at time zone 'UTC')::date, 1)
  on conflict(user_id) do update set requested_at=excluded.requested_at, utc_day=excluded.utc_day,
    calls=case when usage.utc_day=excluded.utc_day then usage.calls+1 else 1 end
  where usage.requested_at <= now() - interval '12 hours'
  returning true into permitted;
  return coalesce(permitted,false);
end;
$$;

create table if not exists private_mt5_ai.analysis_cache (
 user_id uuid not null references auth.users(id) on delete cascade,
 account_id uuid not null references public.api_connections(id) on delete cascade,
 result jsonb not null,
 generated_at timestamptz not null default now(),
 primary key(user_id,account_id)
);
alter table private_mt5_ai.analysis_cache enable row level security;
revoke all on private_mt5_ai.analysis_cache from public,anon,authenticated;
create or replace function private_mt5_ai.read_analysis_cache(p_account uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cached jsonb; next_at timestamptz;
begin
 if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return null; end if;
 if not exists(select 1 from public.api_connections where id=p_account and user_id=auth.uid() and provider='MT5') then return null; end if;
 select result||jsonb_build_object('generatedAt',generated_at) into cached from private_mt5_ai.analysis_cache where user_id=auth.uid() and account_id=p_account;
 select requested_at+interval '12 hours' into next_at from private_mt5_ai.ai_analysis_usage where user_id=auth.uid();
 return jsonb_build_object('result',cached,'nextAt',next_at);
end;
$$;
create or replace function private_mt5_ai.save_analysis_cache(p_account uuid,p_result jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private_mt5_ai.can_use_ai_analysis() then return false; end if;
 if not exists(select 1 from public.api_connections where id=p_account and user_id=auth.uid() and provider='MT5') then return false; end if;
 if not exists(select 1 from private_mt5_ai.ai_analysis_usage where user_id=auth.uid() and requested_at>=now()-interval '3 minutes') then return false; end if;
 if jsonb_typeof(p_result)<>'object' or coalesce(length(p_result->>'analysis'),0)=0 or pg_column_size(p_result)>50000 then return false; end if;
 insert into private_mt5_ai.analysis_cache(user_id,account_id,result)
 values(auth.uid(),p_account,p_result)
 on conflict(user_id,account_id) do update set result=excluded.result,generated_at=now();
 return true;
end;
$$;
revoke all on function private_mt5_ai.read_analysis_cache(uuid),private_mt5_ai.save_analysis_cache(uuid,jsonb) from public,anon,authenticated;
grant execute on function private_mt5_ai.read_analysis_cache(uuid),private_mt5_ai.save_analysis_cache(uuid,jsonb) to authenticated;
create or replace function public.read_analysis_cache(p_account uuid)
returns jsonb language sql security invoker set search_path='' as $$ select private_mt5_ai.read_analysis_cache(p_account); $$;
create or replace function public.save_analysis_cache(p_account uuid,p_result jsonb)
returns boolean language sql security invoker set search_path='' as $$ select private_mt5_ai.save_analysis_cache(p_account,p_result); $$;
revoke all on function public.read_analysis_cache(uuid),public.save_analysis_cache(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.read_analysis_cache(uuid),public.save_analysis_cache(uuid,jsonb) to authenticated;
