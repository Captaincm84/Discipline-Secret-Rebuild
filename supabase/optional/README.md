# Shared market data draft

`shared_market_sync.sql` is an optional, unexecuted draft for the project owner to review in a development database. It requires `pg_net` and `pg_cron` and schedules hourly-candle collection for BTCUSDT, ETHUSDT and SOLUSDT every five minutes. The job checks for responses every minute. It creates database objects and a recurring job, so review usage and existing object names before applying it.

The website's market endpoint uses the shared hourly data when available and fresh. It otherwise uses the existing public Binance feed. Other intervals continue using Binance directly. No database changes are applied by the website deployment.

The SQL has not been run against the target project. An authorized project owner must validate it and confirm the job and stored candles are working before relying on shared collection.

## Additional timeframes

After the hourly setup, review and run `shared_market_timeframes.sql` to extend the existing collector to 15m, 1h, 4h and 1d. It replaces the collector function used by the existing job and preserves stored candles. The website reads each timeframe from the shared store when fresh and otherwise falls back to Binance. The SQL requires validation in the target database before use.

To check collected rows, run `select symbol, interval_name, count(*) from public.smm_market_candles group by symbol, interval_name order by symbol, interval_name;` after the job has run.

## Daily reports

After the first two scripts, review and run `daily_market_reports.sql` in the intended project. It saves a first aggregate report for today and schedules another at 00:10 UTC daily using the existing pg_cron extension. The report covers the latest 100 stored candles per series, missing intervals and freshness. It contains market data only. The website displays up to seven days in Daily Market Reports and supports CSV export.

This SQL is not applied by a GitHub or Vercel deployment. Verify the first report in the target project after running it. The scheduled job stores reports in Supabase; it does not send email or push notifications.
