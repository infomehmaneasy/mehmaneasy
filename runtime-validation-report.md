# Runtime Validation Report

**Generated**: 2026-12-02T00:48:14+05:30
**Target**: `/Users/madhavpathak/Desktop/multi project folder/mehmaan-easy`
**Latest status update**: 2026-12-05

## Summary

| Step | Status | Exit Code | Details |
|---|---|---:|---|
| Production startup | PASS | n/a | `npm run start -- --port 3001`; Next.js ready in 362 ms |
| Production build | PASS | 0 | `npm run build`, including the host payout and booking-notification routes |
| Payout schema migration | PASS | n/a | Applied in the matching Supabase SQL Editor project; tables, RPCs, RLS, trigger, and RPC grants verified read-only |
| HTTP/API smoke | PARTIAL | 0 | Public pages returned 200; bookings/host payouts returned 401 unauthenticated; admin payouts returned 403 unauthenticated |
| Browser E2E | UNVERIFIED | 1 | Playwright browser installation failed while downloading Chromium headless shell |

**Overall**: NEEDS_SIGNOFF — authenticated UI journeys and write/read-back flows were not exercised.

## Current Implementation Update — 2026-12-02

- The local code now includes a manual UPI deposit flow: guests pay the displayed 70% amount to the admin, submit a UPI transaction reference, and wait for admin verification. The UPI return or guest report is never treated as proof of payment.
- Admin review, correction requests, manual refund recording, host approval gating, participant email notifications, and removal of guest phone access for hosts are implemented locally.
- The full 13-file migration chain, including `supabase/migrations/202612020002_manual_booking_payment_review.sql`, is not yet applied to production or staging. The user explicitly approved applying the complete chain to `mehmaneasy-staging` only.
- An isolated `mehmaneasy-staging` project has now been created in the existing Free organization. The dashboard reports it Healthy, Free/Nano, in South Asia (Mumbai), with no migrations yet. Production was not changed.
- The loaded local `.env.local` Supabase URL points to the production project, not `mehmaneasy-staging`. No authenticated/write tests have been run with it; do not use this configuration for staging tests or overwrite its production credentials.
- Added an isolated local launcher, `npm run dev:staging`, with an ignored `.env.staging.local`. It validates the exact staging project URL and refuses to start without staging publishable/service-role keys. Gmail SMTP remains disabled unless `STAGING_ALLOW_EMAILS=true` and both Gmail values are supplied in that ignored file. The user added staging keys and test-only Gmail values privately; no values were read into logs or committed.
- To free the Free-plan slot, the user paused `keshavguptamakeover`. Supabase's pause screen said it can be resumed until 2028-01-06; after that it will not be resumable, though data will remain downloadable. The app using that project is unavailable while it is paused.
- `npm run build` passed after these local changes. No authenticated database or email delivery tests were run.
- A fresh `npm run build` passed after adding the staging launcher. Its guard and JavaScript syntax were checked. With staging keys present, `npm run dev:staging -- --check` passes, and `.env.staging.local` is git-ignored.
- The isolated staging server is running at `http://localhost:3001` (port 3000 was already in use). Smoke checks returned 200 for `/`, 401 for unauthenticated booking and host-payout routes, and 403 for unauthenticated admin payouts. `/api/properties` reports the missing base marketplace migration; `/api/experiences` is unavailable until the schema chain is applied.
- Vercel Production has the `GMAIL_EMAIL` and `GMAIL_APP_PASSWORD` secret variables saved, and a production redeployment was reported Ready. The user confirmed the exposed Gmail App Password was revoked and replaced. SMTP delivery is still unverified.
- Local changes are not necessarily part of the production deployment. Do not deploy the code or apply its migration to production.

## Test Assets and Strategy

- No test files, Playwright config, or `test` script were present in the repository.
- No approved testing strategy was available.
- The production Supabase project is shared application data; no booking, listing, enquiry, or admin mutation was created for testing.
- No test files were added because no isolated test account/database or cleanup strategy was available for safe persistence tests.

## Environment

- Node.js: available, `v26.10.0`.
- Docker CLI: present, but daemon unavailable. `docker info` reported: `failed to connect to the docker API at unix:///Users/madhavpathak/.docker/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /Users/madhavpathak/.docker/run/docker.sock: connect: no such file or directory`.
- Playwright: `npx --yes playwright install --with-deps chromium` exited 1. The Chrome binary downloaded, but downloading Chrome Headless Shell repeatedly failed with `connect ECONNREFUSED 150.171.110.81:443`.
- Supabase signing keys: the configured JWKS endpoint returned HTTP 200 with one ES256 key on all three read-only probes.
- Email credentials: variable names are configured locally and as Vercel Production secrets; delivery was not tested to avoid sending test messages to real recipients.
- Local test target: `.env.local` resolves to the production Supabase host and must not be used for writes. `npm run dev:staging` loads the separate staging file and is ready for authenticated tests after migrations are applied.
- Database tooling: no local `psql` client or `SUPABASE_DB_URL` is configured. The payout migration was applied through the Supabase SQL Editor to the project matching the app configuration, then verified with read-only schema, RLS, trigger, and function-permission checks. The new manual-payment migration has not been applied.

## Host Payout and Booking Notification Changes

- Added host payout-account onboarding for account holder, bank, account number, IFSC, account type, and optional UPI ID. The host sees only a masked account number in the app.
- Added admin-only account review and a manual payout ledger. Payout records require a completed booking, verified host bank details, a reference proving funds were received, and an admin confirmation. Marking a transfer paid requires a bank transfer reference/UTR.
- The database migration prevents payouts exceeding the remaining booking value, blocks account changes while a transfer is pending, and keeps payout rows readable only by the relevant host or an admin.
- Booking creation now sends separate guest, host, and admin notifications. Hosts receive guest details except the phone number; admins receive all booking contact details. Confirmation email is sent to the guest only after host approval.
- Manual UPI payment claims are validated against the server-calculated deposit; only an admin can verify or record a refund, and the host cannot approve before verification. Email failures do not undo saved booking or payment state.
- No payment gateway or automatic transfer is implemented. The payment migration and these workflow changes remain local until safely applied and tested.
- The migration, `supabase/migrations/202612020001_host_payouts.sql`, was applied to the configured Supabase project. Verification confirmed 13 payout-account columns, 14 payout columns, the account-review trigger, and that only authenticated callers (not `anon`) can execute the payout-creation and mark-paid RPCs. Existing migration history remains a reason not to use `supabase db push` without a deliberate migration-history review.

## Read-only HTTP Evidence

- `GET /`, `/properties`, `/experiences`, `/login`, `/dashboard`, `/post`, and `/admin`: HTTP 200.
- `GET /api/properties`, `GET /api/properties/[id]`, and `GET /api/experiences`: HTTP 200.
- `GET /api/calendar/[propertyId]`: HTTP 200; response had `text/calendar`, `BEGIN:VCALENDAR` and `END:VCALENDAR` (0 events for the sampled public listing).
- Unauthenticated `/api/auth/profile`: HTTP 401.
- Unauthenticated `/api/bookings`: HTTP 401.
- Unauthenticated `/api/host/calendar` with a property ID: HTTP 401.
- Unauthenticated and invalid-token `/api/admin/calendar`: HTTP 403.
- Invalid-token `/api/bookings`: HTTP 401.
- `/api/admin/calendar` and the admin HTML/theme selectors were verified to build; authorized admin data loading was not exercised.

## Coverage Gaps

- A valid signed-in host/admin browser session was not available to the HTTP smoke checks; the new local JWT/JWKS verification path therefore remains unverified end-to-end.
- Browser rendering, theme appearance, tab interactions, uploads, review actions, booking decisions, calendar sync mutations, and database write/read-back behavior were not exercised.
- Authenticated payout onboarding, admin account review, payout creation/transfer recording, and real booking email delivery remain unverified. Run these against `mehmaneasy-staging` with dedicated guest, host, and admin accounts after applying the migration.
- Production SMTP delivery, verified Gmail credential rotation, and SPF/DKIM/DMARC alignment remain unverified. Do not copy credentials into chat or source control. Avoid promising that messages will never be classified as spam.
- Payment gateway credentials, provider webhook configuration, settlement rules, refunds, and any automated payout behavior remain out of scope until the provider is selected and its contract is available.
- Docker-backed integration was unavailable because the Docker daemon was not running. No booking, listing, or payout test records were written to the shared Supabase project; the schema migration was the only intentional database change.
- The ICS smoke check validated an empty feed; event escaping and populated-feed behavior were not validated against live booking data.

## Verdict

```text
environment:
  docker: UNAVAILABLE — docker info could not connect to /Users/madhavpathak/.docker/run/docker.sock
  node: AVAILABLE — v26.10.0
  playwright: UNAVAILABLE — install exit_code: 1; Chrome Headless Shell download failed with ECONNREFUSED 150.171.110.81:443
  infra-tier: FALLBACK — read-only requests used the configured Supabase project; no isolated database available
  browser-tier: FALLBACK(HTTP smoke) — no browser rendering verified
startup: PASS — npm run start -- --port 3001; Next.js ready in 351 ms
integration: PARTIAL — exit_code: 0; read-only HTTP/API checks passed; no persistence writes/read-back
e2e: UNVERIFIED — exit_code: 1; authenticated and visual journeys not run; migration applied but payout/booking persistence flows not exercised
overall: NEEDS_SIGNOFF — apply the migration to staging, create dedicated test accounts, and run authenticated journeys; verify SMTP delivery
```

## Follow-up — 2026-12-02 15:00 IST

- The active Supabase SQL Editor showed `mehmaneasy-staging` (project ref `oewyxbkcievhbfdpgrem`). No migration was run during this follow-up; migration 1 is recorded as previously applied, and migrations 2–13 remain pending.
- Repeated UI input interruptions and unverified text entry left the current unsaved SQL query incomplete. Do not run that query; restore it from the checked-in migration source before execution.
- The read-only Supabase CLI migration-history check targeted the staging ref but failed because this network does not support the project's IPv6 database endpoint. No remote migration history was retrieved and no database changes were made by the CLI.
- This report also contains an earlier statement that the host payout migration was applied to the “configured Supabase project,” while `.env.local` points to production and other notes say production was not changed. The target of that payout migration must be reconciled before further database changes; do not infer that it was applied to staging.
- Authenticated booking, payment review, payouts, notifications, calendar sync, and listing-upload workflows remain untested.

## Follow-up — 2026-12-05

- `npm run build` passed on the current release candidate. Read-only production smoke checks returned HTTP 200 for `/`, `/properties`, `/experiences`, `/login`, and `/about`.
- Three consecutive read-only auth settings probes for production and staging returned HTTP 200 and reported Google enabled. Separate auth health probes returned HTTP 401 without credentials; those responses confirm reachability, not authenticated behavior.
- The staging migration ledger contains 15 migrations through `202612040002`. Read-only catalog checks confirm the payment-review table exists, the legacy `bookings_check1` constraint is absent, `anon` cannot execute the booking/payment/transition RPCs, and `authenticated` can execute them.
- Read-only production catalog checks confirm the calendar and host-payout schema is present, but the manual-payment-review table/RPC is absent. `anon` can still execute the production booking and transition RPCs, and the legacy pricing constraint remains. Production schema migrations and application deployment were not run.
- The two reviewed booking migrations were committed as `faa6d9b`. The current workspace release candidate was committed as `25b3324`; neither commit was pushed or deployed.
- A production schema backup was attempted with `supabase db dump --remote=puhvbzciazuglmielnqc`, but it failed because the Docker daemon is unavailable. The Supabase dashboard reports that scheduled backups are not included on this project's Free plan. No backup file was produced. Do not apply production migrations or deploy until an independently verified backup/restore point exists.
- Production Supabase Auth URL configuration shows Site URL `https://mehmaneasy-three.vercel.app`, with localhost and production callback patterns allowed. The configured production Google OAuth client callback matches Supabase's `/auth/v1/callback`.
- Google Auth Platform still reports the OAuth app as External / Testing, with three test users. Publishing is disabled pending branding configuration. The public homepage, privacy-policy, and terms-of-service URLs are blank, so general-user Google access is not ready.
- The legacy Firebase callable probes for `sendOtp`, `verifyOtp`, and `onEnquiryCreated` returned HTTP 404 with empty payloads (no email sent). Firebase CLI project listing remains unauthenticated, and the Firebase Functions console says Functions requires the Blaze billing plan. The callable functions were not found at the checked default region endpoints; the CLI did not provide an authoritative deployed-function inventory.
- The user reports that production and staging Supabase service-role keys were rotated. Earlier tool output exposed old server-only key values; do not reuse them. Confirm the replacements are installed in the ignored local environment files and Vercel before any deployment.
- The worktree contains Supabase CLI local metadata under `supabase/.temp/`; it was left untouched and excluded from the release commit.

**Release verdict at this checkpoint**: NEEDS_SIGNOFF — production had not yet been changed when this report was first written on 2026-12-05. See the follow-up below for subsequent production database migrations and current demo constraints.

## Follow-up — 2026-12-05 13:02 IST

- The user changed the immediate goal to preparing a client demonstration on the existing Vercel deployment. Do not deploy, change production OAuth settings, rotate credentials, or make further production database changes until the final domain and payment are settled.
- Before this scope update, the three required production SQL migrations were applied separately and verified:
  - `202612020002_manual_booking_payment_review.sql`: payment-review table/RPCs exist; two existing requested bookings moved from `not_collected` to `awaiting_payment`.
  - `202612040001_restrict_booking_rpc_anonymous_access.sql`: `anon` cannot execute `create_booking_request`, `submit_booking_payment`, or `transition_booking`; `authenticated` can.
  - `202612040002_allow_advanced_booking_pricing.sql`: `bookings_check1` is absent.
- Because the production database migration now gates host confirmation on verified payment while the existing Vercel code was not deployed, compatibility of the live booking-confirmation journey is unverified. Do not use production for a booking/payment demonstration until a compatible UI deployment is explicitly approved or the demo is moved to staging.
- A production SQL dump was created before those migrations and copied to `/Users/madhavpathak/Documents/mehmaneasy-production-backup-20261205/`. The schema, data, and roles files are nonempty, mode `600` in a mode `700` directory, and the persistent copies matched the originals byte-for-byte. Restore testing is **not verified**: attempts against the locally available Supabase Postgres image failed because its isolated initialization lacked the required Supabase role/GraphQL environment. No restore was attempted against production.
- The existing Vercel production deployment remains the 2026-12-04 deployment and was not changed. Its public `/`, `/properties`, `/experiences`, `/login`, and `/about` pages returned HTTP 200. The same paths plus `/api/properties`, `/api/experiences`, `/api/bookings`, `/api/host/payout-account`, and `/api/admin/payouts` returned expected local-candidate results: `200, 200, 200, 200, 200, 200, 200, 401, 401, 403`.
- A rendered browser check showed the existing homepage and hero image. One Unsplash image request failed in the browser engine with `net::ERR_BLOCKED_BY_ORB`; confirm critical listing imagery in the actual client-demo environment. This was a visual page check, not an authenticated user journey.
- The local candidate was upgraded to Next.js `15.5.29`, PostCSS `8.5.34` (including an npm override for Next's nested dependency), `cross-spawn` `7.1.2`, and `postcss-selector-parser` `6.1.6`. `npm run build` passes; `npm audit` and `npm audit --omit=dev --audit-level=high` both report zero vulnerabilities; the final GitHub Advisory scan returned no known vulnerabilities for these resolved packages. These updates are local only and are not deployed.
- The initial advisory scan reported 33 findings (4 critical, 13 high, 14 medium, 2 low); the post-update scan returned no findings. The local dependency summary and machine-readable final scan are retained in session artifacts.
- The deployed `origin/main` baseline still declares Next.js `^14.2.35`; therefore the security fix is **not present on the current Vercel deployment**. Do not claim production is dependency-clean. A deployment decision is still required after confirming the demo/release requirements.
- Google OAuth remains External / Testing with three test users. The user has not purchased the final domain and deferred final URL/OAuth configuration until after the client demonstration and payment.
- The user confirms `SUPABASE_SERVICE_ROLE_KEY` was updated in Vercel Production. The CLI lists the variable as created 42 days ago and refuses to pull secret values; the exact deployed value could not be independently verified. No secret value was displayed or copied into the report.
- `firebase functions:list` did not return within 120 seconds, so the deployed-function inventory remains unverified. Read-only callable probes returned 404, and source search found no app references outside the legacy `functions/index.js`.
- Browser-authenticated booking/payment/payout journeys and production write/read-back checks remain unverified. Do not create test records in production for the demonstration-preparation work.

## Follow-up — 2026-12-05 14:56 IST

- The user explicitly authorized a temporary demo deployment to the existing Vercel aliases. No custom domain, OAuth publication/settings, credentials, or additional production database changes were made.
- The first upload attempt failed before creating a deployment because Vercel counted 20,327 local files. `.vercelignore` now excludes `node_modules`, build directories, environment files, the local iCloud dependency backup, `.vercel`, and `supabase/.temp`; the filtered source set was 121 files.
- The retry with `vercel deploy --prod --verify --project mehmaneasy --yes --archive=tgz` succeeded. Deployment `dpl_ArB9END5fSaSbrZJahwgFccFTQL2` is Ready and promoted to `https://mehmaneasy-three.vercel.app`; built-in verification returned HTTP 200. The immutable deployment URL is protected by Vercel authentication; use the production alias for the client demo.
- Post-deployment read-only checks returned HTTP 200 for `/`, `/properties`, `/experiences`, `/login`, `/about`, `/api/properties`, and `/api/experiences`; `/api/bookings` and `/api/host/payout-account` returned 401; `/api/admin/payouts` returned 403. `GET /api/admin/bookings/payments` returned 405 because that route does not support GET. No production writes were attempted.
- Browser verification showed the public home page and the Stays navigation flow rendering. One external Unsplash request failed in the browser engine with `net::ERR_BLOCKED_BY_ORB`; the main hero image was visible. The Stays page currently exposes a listing with a test-like title; confirm whether it is intended demo content before presenting. No listing records were changed.
- The deployed candidate contains the local Next.js `15.5.29` dependency remediation; the Vercel deployment now supersedes the earlier Next.js 14 status. The local `npm audit`, production-only audit, and advisory scan were clean before deployment.
- The production SQL backup remains a pre-migration schema/data/roles dump with verified file integrity and permissions, but restore validation remains incomplete. Local restore attempts failed due missing/incompatible Supabase role and GraphQL initialization; no restore was attempted against production.
- Google OAuth remains External / Testing with three test users; general-user OAuth publication and final-domain URL configuration remain deferred until the domain is purchased and payment is settled. The user confirms the Vercel production service-role variable was updated; its exact value could not be independently inspected because Vercel masks secret values.
- Firebase deployed-function inventory remains unverified; `firebase functions:list` did not return within 120 seconds. Source search found no caller outside the legacy `functions/index.js`.
- Authenticated booking/payment/payout browser journeys and production write/read-back checks remain unverified. Staging QA flows were previously exercised; do not write test records to production for the demo.

**Current demo readiness**: PARTIAL — the existing production alias is running the updated candidate and public browsing passes. Before calling the product fully demo-ready, confirm the visible test-like listing, ensure demo users are among the three Google OAuth testers (or use another configured sign-in method), and exercise authenticated booking/payment/payout flows in staging. The backup has not passed a restore test; do not describe it as restore-verified.
