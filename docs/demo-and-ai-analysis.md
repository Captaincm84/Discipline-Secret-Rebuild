# Demo and journal analysis

The page header Demo switch opens an isolated, read-only sample workspace. The demo has 108 example closed journal trades across 36 days (12 days each in October, November and December 2026), matching tracker activity, paper fills and 5,000 clearly labelled synthetic candles. Each month includes wins and losses with an overall positive result. December 2026 is selected by default, with December 28 as the demo's reference day. Switching it off restores the signed-in account and its actual membership. Demo does not activate a membership, save sample data to Supabase, or call the external AI provider. Navigation, chart viewing, local backtest previews and sample journal chat remain available.

## Track Meter

The meter combines the selected journal day with tasks, water, exercise and habit checkboxes. For the “Disciplined” rule, completed daily tracking means every recorded task is done (at least one task), water/exercise goals are met, and at least one good habit is recorded. “Filled something” means any task, habit, water or exercise has been recorded. Profit comes from the selected journal source/account only. Adverse journal warnings take precedence over profitable results. Existing journal quantity-review and session rules are reused; these are review hints, not proof that a broker quantity limit was breached.

Reason, Confirmation and Correction are checked separately. A red warning appears when any column has 50% or fewer filled rows on a day with journal trades. Empty days do not create a warning. The popup is available on hover and keyboard focus. Blank fields, whitespace, dash and N/A count as missing.

Daily strategy and checkbox habits now live in Daily Tracker. Previously stored custom habits and journal notes are retained. Daily strategies also provide strategy grouping for calculated journal analysis.

## Notifications

Only new, current-day Overtrading and QTY Exceed review alerts automatically open the notification list and beep. Routine task/event notices remain in the list. Notice history, event-reminder preferences and generated trade warnings are scoped to the website user, journal source and selected MT5 account. Old unscoped notification history is not reused. Existing history does not beep when the page loads. Browser audio becomes available after a user clicks or presses a key; blocked/unavailable audio leaves the visual alert intact.

## AI setup and diagnosis

The AI server previously returned FUNCTION_INVOCATION_FAILED before membership verification. The API now contains its small timestamp conversion helper directly, avoiding the runtime TypeScript import. The UI distinguishes a service/HTTP failure from denied membership and an expired sign-in.

Calculated analysis and journal chat do not require a model API. Production calculated reports require a signed-in account, an active Elite membership, journal records, and the existing daily_journal_review Supabase RPC. Generate Analysis runs only on click, with one saved report per India calendar day. Saved reports remain visible for their India calendar day. They hide at midnight, when Generate Analysis becomes available again; historical saved data is retained. Demo analysis is calculated locally from the sample journal.

Optional external enhancement requires these Vercel Production environment variables and a new deployment after changes:

- SUPABASE_URL and SUPABASE_ANON_KEY (or their existing VITE_ equivalents), pointing to bucjkeavicyhrnbizczb.
- OPENROUTER_API_KEY: a valid server-only key with usable credits.
- OPENROUTER_MODEL: an available provider/model ID, not a key. Its endpoint must support the existing zero-data-retention settings.

It also requires an active Elite membership and a selected, synced MT5 account owned by that user. Membership is checked server-side; the Demo switch never grants server permissions. GET checks membership/provider readiness and reads saved output without generating a completion. Only the separate Enhance with AI button sends up to 200 closed trades from the selected account and the sanitized snapshot to OpenRouter. No order execution exists in this analysis flow.

The database audit confirmed an active Elite membership and authenticated execute/usage permissions for can_use_ai_analysis and daily_journal_review. If enhancement is unavailable after deployment, inspect the provider readiness message and the returned API error before changing membership records.

## Verification

TypeScript check, production build and all 104 existing/new JavaScript tests passed during this change. Browser checks cover Demo sample values, sample report/chat, journal options, read-only controls, mobile tracker layout and restoring the actual tier.
