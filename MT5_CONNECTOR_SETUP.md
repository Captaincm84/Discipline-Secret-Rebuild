# Discipline Secrets — MT5 Connector and AI Analysis

## Installation
- Close the old START_MT5_SYNC.cmd console before using the connector. Do not run both.
- Run mt5-bridge/releases/MT5_Connector_Setup.exe on 64-bit Windows. It is a locally built, unsigned installer; Windows may display an unknown-publisher warning. No administrator privileges or separate Python installation are required.
- Open MetaTrader 5, sign in to the intended broker account and keep the terminal available.
- Click Connect in the connector and complete the existing Google/Supabase login in the browser. Choose the website's same account. The connector starts at Windows user sign-in and uses the last authorized MT5 account. The terminal itself may still require broker login if MT5 has not remembered it.
- The tray icon opens the connector; closing the window hides it. Disconnect stops syncing and deletes the local saved connection. Exit closes the background application without intentionally logging out.
- An expired/revoked Supabase session or different broker account requires Connect again. Never store the broker password in the connector. DPAPI encrypts saved OAuth tokens under this Windows user. Reinstalling/updates preserve the state directory.
- Sync runs every 30 seconds; the website Journal allows 30, 60 or 120-second polling. A newly closed trade can take up to about one connector cycle plus one webpage polling cycle, depending on timing/network.

## Papertrading market data

- Update with `mt5-bridge/releases/paper-market-update/MT5_Connector_Setup.exe` on this computer. Exit the existing connector from its tray menu first, run Setup, then select Connect. Keep MT5 signed in and add the desired symbols to Market Watch if history is unavailable.
- Papertrading can read up to 100 closed candles per timeframe for XAUUSD, XAGUSD, EURUSD, GBPUSD, AAPL, MSFT and TSLA when the signed-in broker provides them. Broker suffixes are matched when unambiguous. These are underlying units, not MT5 lots.
- The displayed midpoint is a snapshot. Live paper entries are disabled when the last broker quote is more than two minutes old. Replay remains available with saved candles. MT5 data is limited to 100 candles here, including in backtests.
- This connector reads prices and syncs snapshots to the existing Supabase account. It cannot send broker orders. The local installer is unsigned and is not committed to Git.

## Server setup
- Apply supabase/migrations/202612210001_mt5_ai_analysis.sql and 202612210002_ai_selected_account.sql once, before activating the new connector.
- Retain the existing callback redirect: http://127.0.0.1:8765/callback in Supabase Authentication > URL Configuration. Do not change the Google OAuth client secret.
- Vercel Project > Settings > Environment Variables: configure OPENROUTER_API_KEY as a sensitive Production value and OPENROUTER_MODEL as your selected exact OpenRouter model ID; Save then redeploy. Do not use any VITE_ prefix for the OpenRouter secret.
- Existing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are used by the server route for authenticated RLS reads. The public key is not a service-role key.
- Journal > MT5 From local > AI Analysis. Available to administrators and explicitly authorized website users; sends at most 200 of the signed-in user's closed positions and bounded latest snapshot only when Analyze is clicked. A selected model must support a zero-data-retention endpoint. Limits: one call per 30 seconds, 30 calls per UTC day. Set an OpenRouter account spending limit separately.
- The connector reads open positions, pending orders and quotes for relevant/visible Market Watch symbols (up to 30). Quotes are snapshots, not streaming prices. Missing data is not fabricated. No order-send or trading actions exist.

## Build and local tests
- Windows build: py mt5-bridge/connector/build.py (uses local Python 3.14 64-bit, MetaTrader5 and numpy and .NET Framework C# compiler).
- npm run build; node --test tests/mt5-and-ai.test.mjs; py -m unittest discover -s mt5-bridge -p "test_*.py".
- Installer and ZIP are generated under mt5-bridge/releases (not committed to Git). Runtime packages are bundled for local installation only. Source code is in the repository.
- Live first-login, actual reboot, and OpenRouter production calls require user sign-in/setup and explicit reboot permission. Mock tests alone do not establish that live behavior works.
