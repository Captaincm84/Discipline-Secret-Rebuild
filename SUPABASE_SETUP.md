# Discipline Secrets Supabase setup

The frontend enables email/password authentication when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set. Without them, the app remains in local preview mode and shows a small setup notice.

## Connect the project

1. In Supabase, open **Project Settings → API** and copy the Project URL and publishable/anon key.
2. Copy `.env.example` to `.env`, fill in those two values, and restart `npm run dev`.
3. In **Authentication → URL Configuration**, allow the local preview URL (for example `http://localhost:5173`) and your eventual production URL.
4. In **Authentication → Providers**, enable Email. Decide whether email confirmation is required, then configure SMTP before inviting real users.
5. Apply `supabase/migrations/202612010001_discipline_secrets_core.sql` using the SQL editor or Supabase CLI.
6. Assign administrators by setting the trusted `app_metadata.role` claim to `admin` through a server-side admin operation. Never use user-editable metadata or the browser preview selector for real roles.

The frontend provides signup, sign-in, sign-out, password reset and recovery UI. The schema and RLS policies establish account data for profiles, trades, journal entries, memberships, payments, orders, products, settings, notifications, API connection metadata and campaigns. Existing sample pages remain available while credentials are absent. Migrating every sample-data page to live database CRUD is a follow-on wiring task; browser-local sample data is not synced account data.

## Local MetaTrader 5 trade sync

The standalone Windows bridge in `mt5-bridge/` reads closed positions from a running MT5 terminal and upserts them into the signed-in user's `public.trades` rows. Apply `supabase/migrations/202612030001_mt5_trade_sync.sql`, then add `http://127.0.0.1:8765/callback` to Supabase **Authentication → URL Configuration → Redirect URLs** for the bridge's Google PKCE sign-in. Follow `mt5-bridge/README.md` for installation and operation. The bridge uses a Supabase publishable/anon key plus the user's own OAuth session; it must never be configured with a service-role/secret key. The Journal shows synced positions in a separate read-only section from browser-local manual rows.

## Sensitive flows and storage

Payments, membership activation, orders, broker credential exchange and admin role assignment must be performed by trusted Edge Functions/server code. The browser must never receive a Supabase service-role key or broker secrets. `api_connections` stores non-secret metadata only. Private Storage buckets cover profile media, journal attachments and admin-managed product files.

## Backups

The database is provisioned in the Lovable Supabase-backed cloud project. Confirm the database region and backup/point-in-time recovery retention in the project dashboard; availability and retention depend on the selected plan. Before production, enable the required managed backup tier and test a restore. An independent scheduled `pg_dump` backup needs a private destination and credentials, neither of which is configured in this workspace.


## Demo membership

Apply the demo membership migration and use Membership > Upgrade > Checkout to activate one 30-day Pro or Elite demo. No payments or gateway credentials are used. The backend verifies the signed-in account and preserves existing membership history.
