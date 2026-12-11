This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Admin access

Admin access is stored in the database. Staff are customers with a role, managed at
Admin → User management → Roles & permissions. Owners (full access) are granted only from a script:

    npm run admin:owner -- <spurs-id | email | username | phone>
    npm run admin:owner -- <same> --revoke

The person must have logged in to Spur VTU once first. Suspended staff lose admin access.

## Sign-in

VTU authenticates with the node-accounts OIDC service through `@spurs/auth`.
Set `APP_URL` to this app's public origin, `SPURS_ISSUER` to the node-accounts
OIDC issuer, `SPURS_CLIENT_ID` to the client registered for this app, and
`SPURS_SESSION_SECRET` to a random secret. Register `<APP_URL>/auth/callback`
as the client's redirect URI. If the registered client is confidential, also
set `SPURS_CLIENT_SECRET`; leave it unset for a public client. For local
development, set `APP_URL` to `http://localhost:3700`.

The SDK is installed from the node-accounts GitHub repository.

## PostgreSQL

Set `DATABASE_URL` in `.env` to the dedicated VTU PostgreSQL connection string.
Use `.env.example` as a template and keep the real URL private. The app requires
TLS for PostgreSQL connections. Server-side database access is available through
`getPool` and `checkDatabaseConnection` in `lib/db`; the connection pool is
created lazily on first use.
Database connection, pool, idle, and statement timeouts can be tuned with
`DB_CONNECTION_TIMEOUT_MS`, `DB_POOL_MAX`, `DB_IDLE_TIMEOUT_MS`, and
`DB_STATEMENT_TIMEOUT_MS`. Database health checks retry transient connection
failures briefly before reporting unhealthy.

## Android app downloads

The public download button tracks requests through `/download/apk/current`,
which redirects to a short-lived S3 URL for the latest active release. The
download page displays the size recorded for that release. The **Admin → App
downloads** page shows tracked downloads across releases. This measures
download requests, not completed installs. Run `npm run db:migrate` to create
the download counter table.

Run `npm run db:migrate` and configure `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` in `.env` for a private
S3-compatible bucket. Uploads are staged under `uploads/`, verified, and copied
to a separate private key. Configure a lifecycle rule to expire abandoned
`uploads/` objects after one day and CORS to allow `PUT` from your site with the
`content-type` request header. Admins with **settings.manage** can manage S3
releases and help videos under **Admin → App downloads**.

The optional 1GB app download reward is managed on **Admin → App downloads**.
It is disabled by default. Run `npm run db:migrate` before enabling it. For now,
the Android client creates a random installation ID, stores it in SecureStore,
and registers it after sign-in. The server stores only its hash, associates it
with the signed-in customer, and checks it on reward verification and claims.
This is temporary install tracking and rate-limit support, **not proof that the
official APK is genuine**; a modified client can imitate the registration.
No Firebase App Check configuration is used for this flow. Keep
`FIREBASE_SERVICE_ACCOUNT_JSON` configured if the server needs Firebase for
push notifications. Enable the campaign and set its claim cap and duration in
the admin page. Customers must verify the app installation, make a successful
in-app purchase after verification, and confirm the network for their
registered phone. The server delivers one available 1GB data plan to that
registered number; it does not accept a replacement phone number.

## VTU wallet and payment gateway funding

The VTU keeps customer NGN balances and an idempotent wallet ledger in its own
PostgreSQL database. New VTU balances start at zero; existing balances in the
former external wallet are not imported. Run `npm run db:migrate` before
deploying this wallet or payment gateway change.

Set `PROVIDER_SECRET_KEY` in the server environment, then configure the
Flutterwave public key, secret key, and webhook secret hash under
**Admin → Gateways → Payment**. Add `<APP_URL>/api/webhooks/flutterwave` as the
Flutterwave webhook URL. The webhook verifies the configured hash and then
verifies each transaction with Flutterwave before crediting the local ledger.

After successful sign-in or registration, the app checks each enabled funding
provider and automatically provisions any missing permanent bank accounts using
the funding BVN configured by an administrator. The BVN is stored in protected
site settings. All active accounts are shown together on the wallet-funding page;
if one provider fails, another enabled provider can still create an account.

PaymentPoint can be configured alongside Flutterwave under
**Admin → Gateways → Payment** using the API key, API secret, and business ID
from the PaymentPoint account. If PaymentPoint provides a separate webhook
signing key, enter it; otherwise the API secret is used. Configure
`<APP_URL>/api/webhooks/paymentpoint` as its webhook URL. PaymentPoint webhook
signatures are verified with HMAC-SHA256 before a matching account payment is
credited. PaymentPoint account setup requires a valid phone number on the
customer profile. Customers can also use an amount-specific temporary OPay
account.

Admins can configure a per-provider minimum deposit and either a flat or
percentage deposit fee under **Admin → Gateways → Payment**. Fees are deducted
from the amount credited to the wallet. Deposits below the minimum, deposits
fully consumed by the fee, and temporary-account payments with an unexpected
amount are held for manual review instead of being credited. The same page
shows a copyable webhook URL for each payment provider.

Payment provider credentials are encrypted at rest. Set `PROVIDER_SECRET_KEY`
to a dedicated, randomly generated 32-byte base64 key before saving provider
secrets. Keep this key private and back it up securely; changing it makes
previously encrypted provider secrets unreadable.

## Provider webhooks

Run `npm run db:migrate` to add per-provider callback tokens and callback history.
Set `APP_URL` to the public HTTPS origin (without a trailing slash) and configure
`CRON_SECRET` with at least 32 random characters (for example, generate a
32-byte hex value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
Give providers the callback
URL shown on **Admin → Gateways → Webhooks**. Auto-fail is disabled until
enabled on that page. Treat provider callback URLs and `CRON_SECRET` as
credentials.

## Scheduled jobs on cron-job.org

Create a separate cron-job.org job for each endpoint below. Use your deployed
`APP_URL` as the base URL, set the request method to **GET**, schedule it to run
**every minute**, and add this request header:

    Authorization: Bearer <CRON_SECRET>

Leave the request body empty. Keep the secret in the header only; do not put it
in the URL or query string. Store the same `CRON_SECRET` in the app's server
environment.

- `/api/cron/fail-pending` — only needed if auto-fail is enabled under
  **Admin → Gateways → Webhooks**.
- `/api/cron/reconcile` — rechecks pending provider transactions after
  10 minutes and queues unresolved transactions for review after 60 minutes.
- `/api/cron/deliver-webhooks` — delivers queued reseller webhooks and retries
  failed deliveries.
- `/api/cron/send-broadcasts` — continues large broadcasts and starts
  broadcasts at their scheduled time.
- `/api/cron/prune-data` — run this job **once daily** to apply enabled retention
  rules from **Admin → Site settings → Data pruning**. All categories start
  disabled. Account pruning skips staff, positive wallet/cashback balances,
  active funding accounts, and pending or unresolved activity. Transaction
  pruning only removes old successful or failed transactions with no ledger,
  payment, reward, pending-webhook, or unresolved-reconciliation links. The
  append-only audit log is never pruned.

Run `npm run db:migrate` to create the activity log. Find it and the audit log
under **Admin → Transactions → Logs**. The activity log records purchase and
profile events, authenticated API requests, and scheduled job runs.

## Bilalsadasub provider

Run `npm run db:migrate` to add the disabled Bilalsadasub provider preset for
airtime, data, and cable. The migration also updates the body templates for
existing `madisync` airtime, data, and cable endpoints without changing their
base URL or purchase endpoint paths.

In **Admin → Gateways → Providers**, configure the Bilalsadasub username and
password with **Log in for a token** authentication and the **Token** scheme.
The preset requests `/api/user` using HTTP Basic Auth
and reads the `AccessToken` response field. Configure provider network codes,
cable operator codes, and provider plan IDs. The **Auto-fill** action in the
provider settings fetches Bilalsadasub's network IDs and matches them to local
networks by name; unmatched networks keep their existing codes. The migration
adds the catalog request as a **Network catalog** service endpoint, so its
method and path can be managed with the other endpoints. The migration also
configures the same token flow for `madisync`; verify its saved username and
password are the provider's login credentials. Use Bilalsadasub's
[API documentation](https://docs.bilalsadasub.com) to look up IDs for your
account. Keep the preset disabled until credentials and ID mappings are set.

## Public API and webhooks

Run `npm run db:migrate`. Customers on the API package create keys at
`/dashboard/api`. Signed-in mobile users call the same `/api/v1` routes with a
Spurs bearer token and must send their transaction PIN with purchases.

Purchase transactions record their source platform: website purchases are
`web`, mobile bearer-token purchases are `app`, and API-key purchases are
`api`. Bot integrations using an API key can send `X-Spurs-Platform: bot` to
attribute their purchases to `bot`. The sales calculator shows transaction
counts and revenue by platform. Run `npm run db:migrate` to add this tracking.

Set `SPURS_MOBILE_CLIENT_IDS` to the comma-separated OIDC client IDs used by
mobile apps. Configure a scheduled HTTP GET to `/api/cron/deliver-webhooks`
using the cron-job.org settings above. This sends queued reseller webhooks and
retries failed deliveries.

## Announcements

Run `npm run db:migrate` to add the welcome message, broadcast and notifications
tables. Configure `RESEND_API_KEY` and `MAIL_FROM` for email. Set
`FIREBASE_SERVICE_ACCOUNT_JSON` for native
Android app push, or the VAPID variables for browser push. Configure a
cron-job.org job for `/api/cron/send-broadcasts` using the settings above so
broadcasts that outgrow a request can continue in later runs and scheduled
broadcasts start on time. Scheduled broadcasts can also repeat daily, weekly,
monthly, or on a custom interval, with an end date, send limit, or manual stop.

SMS provider credentials and the platform sender ID are managed under
**Admin → Products → Bulk SMS** and stored in PostgreSQL. The Termii fallback
API key is encrypted at rest with `PROVIDER_SECRET_KEY`; no SMS API key or
sender ID needs to be configured in `.env`. Run `npm run db:migrate` before
configuring SMS.

## Connect to a Spurs Business workspace

When a workspace owner asks to connect this VTU site, set the workspace ID and
verification token they provide as `SPURS_BUSINESS_WORKSPACE_ID` and
`SPURS_BUSINESS_VERIFY_TOKEN`. Deploy the site, then the Business app can verify
ownership by reading `/.well-known/spurs-business.json`. The endpoint returns
those two values and disables caching; keep the token private until verification
is complete.

After verification, set the per-workspace secret issued by the Business app as
`BUSINESS_INTERNAL_API_SECRET` on this site and redeploy. This secret is sent
only with authenticated server-to-server requests. Do not expose it in browser
code or commit it to source control.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
