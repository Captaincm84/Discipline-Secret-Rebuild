# Market data collector

The collector runs on a computer or server with persistent disk. It fetches public Binance Spot candles for BTCUSDT, ETHUSDT and SOLUSDT and stores closed candles in SQLite. It does not place orders. Node.js 26 was used for testing.

From the project folder:

```powershell
npm run collector:once
npm run collector:status
npm run collector:run
```

`collector:run` repeats collection every 300 seconds until stopped with Ctrl+C. The process must remain running. The default database is `.market-data/candles.sqlite` and is excluded from Git.

Export candles for the Market Scanner CSV upload:

```powershell
npm run collector:export -- --output .market-data/scanner.csv
```

The export refuses to overwrite an existing file. Choose a new filename when exporting again. To choose a series or interval, append options such as `--symbols BTCUSDT --interval 4h`. Supported intervals are 15m, 1h, 4h and 1d. `--db` selects another database path, and `--every` sets the polling interval in seconds, with a minimum of 60.

The hosted website requests `/api/market-candles` for public Binance candles. Successful responses may be cached by Vercel for 60 seconds, with a 120-second stale revalidation window. The API cache is temporary and does not read the local SQLite database. Vite development uses the public feed directly.

Each request retrieves up to the latest 1,000 candles and deduplicates by symbol, interval and open time. Gaps older than that window require a separate historical import. Failed collections are logged and retried on the next cycle. The collector does not run on Vercel automatically, and its SQLite file is not shared with the hosted website. A persistent host and a shared data service are needed for automatic online delivery.
