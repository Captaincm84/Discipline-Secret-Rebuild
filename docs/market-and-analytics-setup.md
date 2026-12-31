# Website integrations

## Google Analytics
The owner-provided public measurement ID `G-035ESJXV9J` is configured for this site. To override it, set `VITE_GA_MEASUREMENT_ID` (or server `GOOGLE_ANALYTICS_ID`) to your public GA4 measurement ID, for example `G-ABC123DEF4`, in Vercel environment settings and redeploy. No Google password or private key is needed. An invalid configured ID prevents the Google tracking script from loading. Page views contain only a sanitized page name/path; journal data, account IDs, emails and OAuth codes are not sent. Google Analytics uses cookies under the property configuration; update the site privacy disclosure accordingly.

## Watchlist
`MARKETSTACK_API_KEY` is a server-only Vercel environment variable. Never use a VITE_ prefix. Marketstack tickers and exchange coverage depend on the subscription. Stock quotes are end of day, not live. Data sources and errors are available under the Watchlist status disclosure. Crypto uses Binance public ticker streams, reconnects automatically and falls back to 15-second polling. MT5 refreshes every 15 seconds while visible. US stock intraday is probed at 1-minute and then 15-minute intervals, subject to the provider subscription; unsupported feeds fall back to EOD. Intraday stock refreshes poll every minute; EOD results refresh after 30 minutes or manually and reuse a server cache. Type-ahead uses a local catalog plus debounced, authenticated Marketstack ticker search; no provider key is sent to the client. Each ticker can consume provider quota. India example `RELIANCE.NS` must be confirmed against your Marketstack plan's ticker list. Crypto uses Binance public 24-hour ticker data. Forex uses only the selected account's existing read-only MT5 snapshot. Stale prices are labelled. No orders are placed.

NSE's public informational/MCP data is not a redistribution feed for a commercial website. A licensed NSE feed is not enabled; use a provider subscription that permits this display.

## Daily quotes
ZenQuotes is called server-side in cached batches, with attribution. Topics rotate through discipline, life, richness and exercise. A header light bulb shows the current quote after 9 AM and after 9 PM, using the local clock. It blinks until that slot is opened; read status is stored per user/date/slot on this device. Before 9 AM it shows the next release time. This does not send notifications while the site is closed. Free batches are filtered by text. If no topic match is available, an original Daily Reflection is explicitly attributed to Discipline Secrets. Optional `ZENQUOTES_API_KEY` stays server-only.

## Journal
CSV exports reflect the selected day and current table filter, scoped to the selected Journal account/source. Existing Elite export entitlement remains enforced; Demo exports contain sample data. Hint profiles are stored in the user's workspace separately for Manual and each MT5 account. Choose Scalping, Intraday or Swing under Admin Dashboard → Hint Rules. Edits are staged until Save; each mode retains its own rules. Save applies locally and queues the existing account workspace sync. All three start with the current rules until edited.


## Demo and shared sample data
First-time visitors on a signed-in account start with Demo enabled; existing workspace users retain normal mode unless they choose Demo. Choices are saved per account on this browser. Demo edits are blocked and open a highlighted read-only notification. Account data is never used as Demo data.

The fixed manual sample and Demo opening date (December 28, 2026) share 10 trades, net +237, and examples of Quick Trade, Loss Recovery, Revenge, Overtrading and Exceed. Other demo dates keep their original three trades; seven appended trades have zero net P&L so the original positive/negative day totals remain intact. The tracker meter honestly reflects the new warning examples, even on profitable days. Existing real manual trades are preserved during sample migration.

The free ZenQuotes feed requires attribution: the long attribution is reduced to a small ZenQuotes link, not removed. Unread quotes blink until opened, separately for each morning/night slot.

## Google account selection and chart dialogs
The Google OAuth request explicitly includes `prompt=select_account` on desktop and mobile. Google controls the final account chooser UI; an existing browser account can still affect its presentation. The PKCE and callback origin flow remains in place.

Charts are restored to their earlier TradingView toolbar and indicator controls. The added Candles/Bars/Line/Area dropdown has been removed. Chart branding remains part of the free TradingView widget.

Watchlist numeric cells align right in fixed compact columns. Non-Forex prices, changes, percentages and compact volumes display two decimal places. Forex prices retain market precision (5 decimals for pairs, 3 for JPY, 2 for metals) so real tick movements remain visible. Forex reads the selected broker account independently of the Journal source; Auto uses the latest synced account. Stale quotes stay explicitly flagged. Calculations and feed values keep their original precision.

Papertrading market orders can add to an existing long/short position within shared account buying power. The guard quantity and weighted entry update for the total position. Stop orders remain entry orders for a flat position; the toggle returns to Market after a pending fill. No fixed small quantity cap is imposed; buying power, price and open units govern sizing.
