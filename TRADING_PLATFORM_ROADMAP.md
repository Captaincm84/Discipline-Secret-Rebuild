# Trading platform development

Based on the supplied Workflow Trading Platform plan. Start with one market, timeframe and strategy. Keep all execution simulated.

| Phase | Status | Next work |
|---|---|---|
| 1 Market data and scanner | CSV scanner, up to 10,000 paginated Binance candles per supported crypto symbol, MT5 exporter, local scheduled Forex collector with broker-separated storage and historical backfill/coverage reporting, quality checks, shared crypto candles and sync monitor implemented | Verify longer Forex historical coverage and evaluate permitted hosted Forex delivery |
| 2 Chart analysis | Candlesticks, swings, levels, patterns, timeframe comparison, BOS/CHoCH and non-overlapping chronological breakout observations on up to 10,000 candles implemented | Evaluate on larger unseen historical datasets |
| 3 News and calendar | News page with Forex News, Top Stories and TradingView calendar; workspace event list, CSV/ICS import and official Fed headlines implemented | Find a hosted-accessible structured calendar feed for risk integration; TradingView calendar is display-only |
| 4 Five agents | Rule-based five-review preview, candle quality/freshness, planned stop risk with optional fee/spread/slippage/gap stress, portfolio limits, timed manual news review and saved decision journal implemented | Add broader independent calendar inputs and validate risk assumptions |
| 5 Backtesting and risk | Virtual sizing, backtests, validation, paper limits, cross-symbol exposure, ECB reference conversion, daily historical ECB conversion and spread/cost breakdown implemented | Add richer execution models |
| 6 Paper trading | Workspace-saved virtual ledger, detailed CSV journal, simulated limit/stop orders, partial fills, costs, optional per-candle volume participation caps and 1–60 candle forward decision observations implemented | Validate volume units before interpreting liquidity caps |
| 7 Dashboard and automation | Operational dashboard, market quality monitoring, downloadable snapshots, opt-in high-impact event reminders while the site is open and daily report API implemented | Verify recurring report runs and add unattended notifications |

The scanner accepts `symbol,time,open,high,low,close,volume` CSV rows. It requires at least 21 candles per symbol. Its ranking is an illustrative heuristic and has not been validated as a trading signal. Demo candles are synthetic. No order execution is implemented.

The chart panel uses two closed candles on each side to confirm a pivot. Trend compares the latest two confirmed highs and lows. Support and resistance are nearby historical pivots and can be absent when data is insufficient.

The backtest uses closed-candle EMA crossover signals at the next open, fractional units, configurable fees and slippage, and closes any remaining position at the final close. It reports close-based drawdown and excludes margin, funding and liquidity constraints. Results are illustrative.

The research modules use manually entered session calendar/news events, independent 70/30 backtest segments and fixed-rule rolling holdout windows. Paper ledgers are saved per symbol to the account workspace and can be exported as CSV. Fills use the last loaded close. No live orders are sent. Workspace sync depends on the existing account service and browser connectivity.

Optional Binance refresh runs every 60 seconds while the scanner page is open. Freshness estimates the candle interval from timestamps. Paper limit orders are checked manually against a later loaded closed candle and fill at that close when the limit is met and risk checks pass. Calendar CSV columns are `title,time,impact,kind`; timestamps must include a timezone, impact must be Low/Medium/High and kind News/Calendar.

Cross-symbol paper limits use a user-defined account currency, capital base and manually dated quote-conversion marks. When enabled, missing marks or marks older than 24 hours block new buys. Exposure is gross position value; symbol cash balances remain separate. Changing account currency clears conversion marks for re-entry.

When the saved account currency is USDT, supported Binance crypto marks can be refreshed from public prices. Optional refresh runs every five minutes while the panel is open. Other currencies and Forex marks remain manual. Paper P&L uses weighted average cost and includes configured paper fees.

Candle quality reports invalid values, duplicate timestamps, ordering and unusually large intervals. Paper stop orders trigger on a later closed candle and fill at its close. Backtest metrics include profit factor, expectancy and average loss based on simulated net trade P&L.

Saved datasets are kept in the current browser’s IndexedDB, grouped by workspace user. They do not sync across devices. The System Overview summarizes loaded symbols, paper positions, pending orders, saved decisions and upcoming high-impact calendar events. A saved high-impact event within 30 minutes overrides a clear news preview.

The standalone SQLite collector supports one-shot and scheduled collection on a persistent computer or server. See `tools/collector/README.md` for commands and CSV export. It is not an automatically running Vercel service.

Production candle requests use a Vercel API route with a temporary cache. Fresh shared Supabase candles are preferred for BTC, ETH and SOL across 15m, 1h, 4h and 1d. The route falls back to public Binance data when shared data is unavailable or stale. The Market Sync Monitor reports candle quality for the shared data. The route does not read the local SQLite file.

For crypto, open Market Scanner, select a timeframe and press Load Binance crypto. This requests closed BTCUSDT, ETHUSDT and SOLUSDT spot candles from Binance's public market-data endpoint. Availability depends on network and region. Refresh manually to update.

Load Binance history requests up to 10,000 closed candles for BTC, ETH and SOL at the selected timeframe. Auto-refresh merges newer candles while keeping the historical window. The API limit or network availability can result in fewer rows; check the loaded row count before research.

For Forex on Windows, use an existing MT5 terminal with the desired symbols available and the MetaTrader5 Python package installed. The one-shot exporter remains available through `python tools/export_forex_candles.py`. Broker symbol names may have suffixes. Forex volume is tick volume. Hosted Forex delivery is not configured.

The local scheduled collector is documented in `tools/FOREX_COLLECTOR.md`. It stores closed candles in local SQLite and refreshes scanner CSV files. Broker data remains local; hosted delivery requires a permitted data source and separate integration.

NSE is deferred. Its official real-time feed is offered by subscription. Check data licensing and broker plans before adding it.

Before relying on a strategy, validate it on unseen data and run a forward paper test. The supplied plan suggests 30–90 trading days.

Chart setup checks compare the latest close with pivots confirmed on earlier candles. The optional candle-range paper fill model uses high and low to detect triggers and the opening price for gaps. Intracandle ordering and liquidity remain unmodeled.

Breakout validation compares non-overlapping directional forward close changes in chronological segments, using at most 10,000 candles and 1–60 candle horizons. It does not estimate executable returns. Paper fills can include configurable quote-currency fees and adverse slippage, with limit prices respected. The operational snapshot exports aggregate workspace counts and the latest shared candle health report. Daily reports can be scheduled in Supabase.

The live daily report API returned 24 healthy records for 2026-12-26, covering 99–100 candles per symbol and timeframe. The optional Supabase SQL schedules report snapshots at 00:10 UTC; verify a later report date to confirm recurrence. The Federal Reserve monetary-policy RSS is refreshed while the scanner is open. Calendar ICS import supports timed, timezone-aware, non-recurring events; review imported times and impact. BLS documents an automatically updated ICS calendar, but direct feed requests returned HTTP 403 from the available environment. Import its downloaded ICS file manually. No automatic BLS-to-risk integration is configured. The News page TradingView calendar remains an embedded display.

The Dashboard notification menu can opt into a browser reminder 15 minutes before saved high-impact workspace events. It checks every 30 seconds while the site is open. Browser notification permission is requested only after the user selects Enable event reminders. This is not an unattended server notification.

The decision preview checks candle freshness and quality, estimated long-stop risk against the entered budget, and paper portfolio limits. A manual clear-news review expires after 30 minutes; saved high-impact events override it. Stop risk can include user-entered fees, spread, slippage and an adverse gap assumption. These default to zero and cannot predict actual fills. The five reviews are deterministic rules and do not place orders.

The currency converter uses daily ECB reference rates for supported fiat currencies. USDT requires a manual rate. Backtest equity can be converted using the last ECB reference date before each UTC day from the latest 90-day history feed. Missing rates or rates older than seven days block the conversion. This remains indicative, excludes conversion execution costs and only covers the sampled equity curve. Backtest spread is split between entry and exit and reported alongside fees and slippage.

Paper orders support an optional maximum quantity per order per candle and a shared volume participation cap across all orders checked on that candle. Rechecking the same candle cannot fill the same order again. A partially filled stop continues at the next checked candle's open or close, according to the selected model. Journal exports include order type, model, reference price, effective slippage, quote-currency fees and configured candle volume cap when available. Volume caps are assumptions. MT5 Forex volume may be tick counts rather than traded quantity. Queue position, market depth and intrabar timing are not modeled.

Forward evaluation observes complete later candles for saved long-review snapshots at 1, 3, 5, 10, 20, 30 or 60 candle horizons. It records the saved close as a reference, subsequent close movement and favorable/adverse excursions. It requires matching timeframe and complete history. Optional auto-save runs while the panel is open; scanner refresh must be enabled separately to obtain newer candles. These observations exclude execution costs and do not represent actual fills.

The News page already displays a TradingView Economic Calendar and provides Forex News and Top Stories. Its embedded calendar is visual only. Decision reviews use separately saved workspace events and a time-limited manual news confirmation. No automatic structured calendar integration is claimed.
