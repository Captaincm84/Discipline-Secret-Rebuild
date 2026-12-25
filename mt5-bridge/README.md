# Discipline Secrets MT5 bridge

**Recommended:** install the new Windows tray connector. See [MT5 connector setup](../MT5_CONNECTOR_SETUP.md). The following instructions describe the legacy command-line bridge.

This separate Windows utility reads **closed** positions from an already-open MetaTrader 5 terminal and upserts them into the signed-in user's `public.trades` rows in Supabase. The Discipline Secrets Journal reads those rows for the selected closing date. The bridge never sends, modifies, or closes broker orders, and it does not ask for or store the MT5 password.

## One-time setup

1. Apply `supabase/migrations/202612030001_mt5_trade_sync.sql` in the Supabase SQL Editor.
2. In Supabase **Authentication → URL Configuration → Redirect URLs**, add exactly `http://127.0.0.1:8765/callback`. Google Cloud's authorized callback remains the Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`).
3. Install 64-bit Python on the same Windows computer as MT5. Open PowerShell in this folder and run:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   py -m pip install -r requirements.txt
   ```

4. Fill `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env` from Supabase **Project Settings → API**. Use the publishable/anon key, never the service-role key. `.env` is ignored by Git.
5. Keep MT5 open and signed in to the intended trading account. Start the bridge:

   ```powershell
   py bridge.py
   ```

6. A browser opens Google sign-in. Use the same Supabase user as the Discipline Secrets website. The bridge syncs immediately, then checks again every 60 seconds. Keep its console open while MT5 is running. Use `py bridge.py --once` for a single sync, or `py bridge.py --dry-run --once` to count eligible closed positions without writing any rows.
7. In the website Journal, choose the trade's closing date and open **MT5 closed trades · Supabase → automatic sync**.

The bridge retains its OAuth access/refresh tokens in memory only; restarting it requires signing in again. It rescans the most recent 90 days each cycle and uses a stable account/position identity, so repeated syncs update the same row instead of duplicating it. Use `--lookback-days 365` to backfill a longer history. History requests include a forward buffer for broker-server clocks ahead of UTC so newly closed positions are not delayed by a timezone difference. Existing trade timestamp formatting is unchanged.

On Windows, double-click `TEST_MT5_CONNECTION.cmd` for a read-only connection test or `START_MT5_SYNC.cmd` for continuous synchronization. After an update to `bridge.py`, stop the running bridge and launch it again to load the new code.

MT5 reversal (`INOUT`) positions are skipped for manual review. Partial closes are combined into one position row when the entire position is closed. Values are in the account's deposit currency; the website does not convert currencies.
