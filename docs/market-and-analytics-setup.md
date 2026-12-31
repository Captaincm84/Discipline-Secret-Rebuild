# Website integrations

## Google Analytics
The owner-provided public measurement ID `G-035ESJXV9J` is configured for this site. To override it, set `VITE_GA_MEASUREMENT_ID` (or server `GOOGLE_ANALYTICS_ID`) to your public GA4 measurement ID, for example `G-ABC123DEF4`, in Vercel environment settings and redeploy. No Google password or private key is needed. An invalid configured ID prevents the Google tracking script from loading. Page views contain only a sanitized page name/path; journal data, account IDs, emails and OAuth codes are not sent. Google Analytics uses cookies under the property configuration; update the site privacy disclosure accordingly.

## Watchlist
`MARKETSTACK_API_KEY` is a server-only Vercel environment variable. Never use a VITE_ prefix. Marketstack tickers and exchange coverage depend on the subscription. Stock quotes are end of day, not live. Data sources and errors are available under the Watchlist status disclosure. Crypto and MT5 refresh every 15 seconds while visible; stock requests are refreshed every 30 minutes or manually and reuse a server cache. Each ticker can consume provider quota. India example `RELIANCE.NS` must be confirmed against your Marketstack plan's ticker list. Crypto uses Binance public 24-hour ticker data. Forex uses only the selected account's existing read-only MT5 snapshot. Stale prices are labelled. No orders are placed.

NSE's public informational/MCP data is not a redistribution feed for a commercial website. A licensed NSE feed is not enabled; use a provider subscription that permits this display.

## Daily quotes
ZenQuotes is called server-side in cached batches, with attribution. Topics rotate through discipline, life, richness and exercise. A header light bulb shows the current quote after 9 AM and after 9 PM, using the local clock. It blinks until that slot is opened; read status is stored per user/date/slot on this device. Before 9 AM it shows the next release time. This this does not send notifications while the site is closed. Free batches are filtered by text. If no topic match is available, an original Daily Reflection is explicitly attributed to Discipline Secrets. Optional `ZENQUOTES_API_KEY` stays server-only.

## Journal
CSV exports reflect the selected day and current table filter, scoped to the selected Journal account/source. Existing Elite export entitlement remains enforced; Demo exports contain sample data. Hint profiles are stored in the user's workspace separately for Manual and each MT5 account. Choose Scalping, Intraday or Swing under Admin Dashboard → Hint Rules. Edits are staged until Save; each mode retains its own rules. Save applies locally and queues the existing account workspace sync. All three start with the current rules until edited.
