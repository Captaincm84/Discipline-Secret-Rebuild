# Shared market data draft

`shared_market_sync.sql` is an optional, unexecuted draft for the project owner to review in a development database. It requires `pg_net` and `pg_cron` and schedules hourly-candle collection for BTCUSDT, ETHUSDT and SOLUSDT every five minutes. The job checks for responses every minute. It creates database objects and a recurring job, so review usage and existing object names before applying it.

The website's market endpoint uses the shared hourly data when available and fresh. It otherwise uses the existing public Binance feed. Other intervals continue using Binance directly. No database changes are applied by the website deployment.

The SQL has not been run against the target project. An authorized project owner must validate it and confirm the job and stored candles are working before relying on shared collection.
