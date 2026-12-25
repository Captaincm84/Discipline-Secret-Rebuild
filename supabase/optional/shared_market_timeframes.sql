-- Run after shared_market_sync.sql. Reuses the existing scheduled job.
-- Review in the target project before running. No historical rows are deleted.
create or replace function smm_market.collect() returns void
language plpgsql as $$
declare
  job record; response record; candle jsonb; sym text; frame text; request bigint;
  now_ms bigint := floor(extract(epoch from now()) * 1000);
  ot bigint; o numeric; h numeric; l numeric; c numeric; v numeric;
begin
  for job in select * from smm_market.requests where completed_at is null loop
    select status_code, content, error_msg into response
      from net._http_response where id = job.request_id;
    if found then
      begin
        if response.status_code is distinct from 200 then
          raise exception 'Feed response %, %', response.status_code, coalesce(response.error_msg, 'request failed');
        end if;
        if jsonb_typeof(response.content::jsonb) <> 'array' then raise exception 'Invalid feed response'; end if;
        for candle in select value from jsonb_array_elements(response.content::jsonb) loop
          if (candle->>6)::bigint >= now_ms then continue; end if;
          ot := (candle->>0)::bigint; o := (candle->>1)::numeric; h := (candle->>2)::numeric;
          l := (candle->>3)::numeric; c := (candle->>4)::numeric; v := (candle->>5)::numeric;
          if ot > 0 and l > 0 and h >= greatest(o,c) and l <= least(o,c) and v >= 0 then
            insert into smm_market.candles values (job.symbol,job.interval_name,ot,o,h,l,c,v)
            on conflict (symbol,interval_name,open_time) do update
              set open=excluded.open, high=excluded.high, low=excluded.low, close=excluded.close, volume=excluded.volume;
          end if;
        end loop;
        update smm_market.requests set completed_at=now(), last_error=null
          where symbol=job.symbol and interval_name=job.interval_name;
      exception when others then
        update smm_market.requests set completed_at=now(), last_error=left(sqlerrm,300)
          where symbol=job.symbol and interval_name=job.interval_name;
      end;
    elsif job.queued_at < now() - interval '10 minutes' then
      update smm_market.requests set completed_at=now(), last_error='Response expired'
        where symbol=job.symbol and interval_name=job.interval_name;
    end if;
  end loop;
  foreach sym in array array['BTCUSDT','ETHUSDT','SOLUSDT'] loop
    foreach frame in array array['15m','1h','4h','1d'] loop
      if not exists (select 1 from smm_market.requests where symbol=sym and interval_name=frame
        and (completed_at is null or queued_at > now() - interval '5 minutes')) then
        request := net.http_get(url := 'https://data-api.binance.vision/api/v3/klines',
          params := jsonb_build_object('symbol',sym,'interval',frame,'limit','100'), timeout_milliseconds := 15000);
        insert into smm_market.requests values (sym,frame,request,now(),null,null)
        on conflict (symbol,interval_name) do update set request_id=excluded.request_id,
          queued_at=excluded.queued_at, completed_at=null, last_error=null;
      end if;
    end loop;
  end loop;
end;
$$;
