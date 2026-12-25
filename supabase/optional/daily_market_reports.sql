-- Run after shared_market_sync.sql and shared_market_timeframes.sql.
-- Stores daily aggregate market-data reports. Re-running updates today's report.
create table if not exists smm_market.daily_reports (
  report_day date not null, symbol text not null, interval_name text not null,
  candle_count integer not null, missing_count integer not null,
  latest_open_time bigint, status text not null,
  primary key (report_day,symbol,interval_name)
);

create or replace view public.smm_daily_market_reports as
  select distinct report_day,symbol,interval_name,candle_count,missing_count,latest_open_time,status
  from smm_market.daily_reports;

create or replace function smm_market.report_daily() returns void
language plpgsql as $$
declare
  report_date date := (now() at time zone 'UTC')::date;
  now_ms bigint := floor(extract(epoch from now())*1000);
begin
  with frames(name,ms) as (values ('15m',900000::bigint),('1h',3600000::bigint),
    ('4h',14400000::bigint),('1d',86400000::bigint)),
  expected as (select symbol,name,ms from unnest(array['BTCUSDT','ETHUSDT','SOLUSDT']) as s(symbol) cross join frames),
  ranked as (
    select symbol,interval_name,open_time,
      row_number() over (partition by symbol,interval_name order by open_time desc) as rn
    from smm_market.candles
    where symbol in ('BTCUSDT','ETHUSDT','SOLUSDT') and interval_name in ('15m','1h','4h','1d')
  ),
  gaps as (
    select symbol,interval_name,open_time,
      lag(open_time) over (partition by symbol,interval_name order by open_time) as previous
    from ranked where rn<=100
  ),
  summary as (
    select e.symbol,e.name,e.ms,count(g.open_time)::integer as total,max(g.open_time) as latest,
      coalesce(sum(greatest(0,(g.open_time-g.previous)/e.ms-1)) filter (where g.previous is not null),0)::integer as missing
    from expected e left join gaps g on g.symbol=e.symbol and g.interval_name=e.name
    group by e.symbol,e.name,e.ms
  )
  insert into smm_market.daily_reports
    select report_date,symbol,name,total,missing,latest,
      case when latest is null then 'unavailable'
        when now_ms-(latest+ms)>2*ms then 'stale'
        when missing>0 or total<21 then 'warning' else 'healthy' end
    from summary
  on conflict (report_day,symbol,interval_name) do update set
    candle_count=excluded.candle_count,missing_count=excluded.missing_count,
    latest_open_time=excluded.latest_open_time,status=excluded.status;
end;
$$;

select smm_market.report_daily();
select cron.schedule('smm-rebuild-daily-market-report-v1','10 0 * * *','select smm_market.report_daily()');
