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


## Razorpay one-time membership payments

This workspace contains a Razorpay Standard Checkout scaffold for one-time Pro/Elite membership payments (currently ₹299 and ₹599 for one month). The browser cannot set the amount or activate a plan: an authenticated Edge Function creates the order, a second function verifies the signed checkout response against Razorpay's captured payment API, and a signed webhook reconciles captured/failed payments. Membership activation is atomic and idempotent across webhook and browser verification. Free remains free; renewal is manual and no recurring/subscription/automatic debit flow is implemented.

Before enabling a real checkout:

1. Configure this local app's Supabase URL and publishable key as described above, then apply both migrations in order, including `supabase/migrations/202612010002_razorpay_one_time_memberships.sql`.
2. In **Supabase → Edge Functions → Secrets**, securely add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Never put the key secret or webhook secret in `.env`, frontend code, or chat.
3. Deploy `razorpay-create-order`, `razorpay-verify-payment` and `razorpay-webhook`. Configure Razorpay's webhook URL as `https://<your-project-ref>.supabase.co/functions/v1/razorpay-webhook`, subscribe to `payment.captured` and `payment.failed`, and use the exact same webhook secret in both dashboards.
4. First use Razorpay test credentials and test cards/UPI in the gateway sandbox. This workspace has not performed a charge or confirmed a live webhook.
5. Set up a trusted scheduled job to call `public.expire_memberships()` daily. This project defines the expiry routine but does not configure a scheduler. Expiry will not debit or renew a customer; the customer must choose and consent to a new one-time checkout.

Checkout stores only billing receipt details and gateway IDs. It never requests or stores card, bank, or UPI credentials. Payment history is scoped to the signed-in account; the receipt preview is for record keeping and is not represented as a tax invoice.
