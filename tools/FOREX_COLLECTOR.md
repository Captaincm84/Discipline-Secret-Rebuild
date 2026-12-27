# Local Forex collector

The collector reads closed candles from the local MT5 terminal and writes a local SQLite database and scanner CSVs. It does not send broker data to GitHub or the hosted website.

On Windows, keep MT5 available and install the MetaTrader5 Python package for the Python interpreter used by `py`. From the project folder:

```powershell
py tools/forex_collector.py once
py tools/forex_collector.py status
py tools/forex_collector.py run
```

`run` repeats every 300 seconds until Ctrl+C. Do not start a second copy if one is already running. Use `--symbols EURUSD GBPUSD USDJPY`, `--frames 15m 1h 4h 1d`, `--count 100` or `--every 300` to choose the series and interval. An exact broker symbol is preferred; a unique suffix variant such as EURUSDm is recognized. If several variants exist, specify the exact broker name.

CSV files are regenerated under `.market-data/forex/`. Upload the matching file, for example `forex-1h.csv`, using Market Scanner → Upload CSV. Tick volume is used. The local database is `.market-data/forex.sqlite`. Both are excluded from Git. The website cannot directly read local files.

For a background process started in this session, the PID and logs are under `.market-data/forex-collector.*`. Check the process identity before stopping it. The collector does not start automatically after Windows restarts. Review broker data terms before sharing exported candles.

## Broker source separation

New candles are stored by MT5 server, exact broker symbol, timeframe and timestamp. Each requested symbol and timeframe exports only its most recently collected source. Existing legacy rows remain in the database but are not included in the new export. Run `once` successfully to populate the new tables. A failed symbol prevents automatic replacement of that timeframe's CSV. Source names and candles remain local.

## Historical backfill

From the project folder, with MT5 available:

```powershell
py tools/forex_collector.py backfill --days 90 --chunk-days 7
py tools/forex_collector.py coverage
```

Backfill requests UTC ranges in chunks for the selected symbols and timeframes. Use `--symbols` and `--frames` to narrow the request. Only closed candles are saved. Repeated requests update matching timestamps. Coverage reports the first and last stored candle openings and the count for each active series. Broker history limits and market closures can reduce coverage. A successful response does not guarantee a complete trading calendar. Check coverage before testing.

The collector uses `MT5_TERMINAL_PATH` when set; otherwise it tries the standard Windows install path `C:\Program Files\MetaTrader 5\terminal64.exe` and then MT5 auto-discovery. You can override it with `--terminal-path "C:\path\to\terminal64.exe"` if you have more than one terminal installation.

The generated CSVs may include the full stored history. The scanner accepts up to 100,000 rows per file. Broker data remains local and is not deployed.
