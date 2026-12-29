create table if not exists private_mt5_ai.daily_journal_reviews (
 user_id uuid not null references auth.users(id) on delete cascade,
 scope text not null, review_day date not null, report jsonb not null,
 generated_at timestamptz not null default now(),primary key(user_id,scope,review_day)
);
alter table private_mt5_ai.daily_journal_reviews enable row level security;
revoke all on private_mt5_ai.daily_journal_reviews from public,anon,authenticated;
create or replace function private_mt5_ai.daily_journal_review(p_scope text,p_report jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved jsonb; uid uuid=auth.uid();
begin
 if uid is null or not private_mt5_ai.can_use_ai_analysis() then raise exception 'Active Elite membership required'; end if;
 if p_scope<>'manual' and not exists(select 1 from public.api_connections where user_id=uid and provider='MT5' and 'mt5:'||id::text=p_scope) then raise exception 'Journal account unavailable'; end if;
 if p_report is not null then
  if pg_column_size(p_report)>100000 then raise exception 'Report too large'; end if;
  insert into private_mt5_ai.daily_journal_reviews(user_id,scope,review_day,report)
  values(uid,p_scope,(now() at time zone 'Asia/Kolkata')::date,p_report)
  on conflict do nothing;
 end if;
 select report||jsonb_build_object('createdAt',floor(extract(epoch from generated_at)*1000)) into saved
 from private_mt5_ai.daily_journal_reviews where user_id=uid and scope=p_scope order by review_day desc limit 1;
 return saved;
end; $$;
revoke all on function private_mt5_ai.daily_journal_review(text,jsonb) from public,anon;
grant execute on function private_mt5_ai.daily_journal_review(text,jsonb) to authenticated;
create or replace function public.daily_journal_review(p_scope text,p_report jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$ select private_mt5_ai.daily_journal_review(p_scope,p_report); $$;
revoke all on function public.daily_journal_review(text,jsonb) from public,anon;
grant execute on function public.daily_journal_review(text,jsonb) to authenticated;
