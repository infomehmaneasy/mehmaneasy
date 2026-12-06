# Mehmaan Easy

**Stay Better. Book Easier.**

Mehmaan Easy is an India-focused curated-stays marketplace. The current app includes guest discovery, host listing submission, verified listing moderation, host-managed booking requests, an admin-managed experiences catalogue, and real-time support chat.

Guest discovery includes a persistent light/dark appearance preference, an interactive listings map with host-controlled exact pins and city-area fallbacks, and the interactive Décor Studio moodboards.

## Backend

- **Supabase Auth** handles email/password registration, Google sign-in, and sessions. Email confirmation is disabled for the intended low-friction test flow; Google sign-in remains provider-verified.
- **Supabase Postgres** stores profiles, listings, private property details, and support enquiries.
- **Supabase Storage** stores listing photos in the public `property-images` bucket and admin-managed home/destination covers in `site-media`. Payment screenshots are stored privately in `booking-payment-proofs` and shared through short-lived signed links with the guest and admins only.
- **Cloudinary is not required** for the current listing-photo workflow; it can be added later if image transformations/CDN features are needed.

The browser uses the public Supabase publishable key together with Postgres Row Level Security. A Supabase service-role key is used only by server-side operations and must never be exposed to browser code, added to a `NEXT_PUBLIC_*` variable, or committed.

## Supabase setup

1. In the Supabase dashboard, open **SQL Editor** and run the migrations in order:
   - [`supabase/migrations/202610190001_marketplace.sql`](./supabase/migrations/202610190001_marketplace.sql) creates the marketplace schema.
   - [`supabase/migrations/202610190002_booking_requests.sql`](./supabase/migrations/202610190002_booking_requests.sql) enables payment-free booking requests and their role policies.
   - [`supabase/migrations/202610190003_booking_contact_privacy.sql`](./supabase/migrations/202610190003_booking_contact_privacy.sql) restricts participant contact details until a booking is confirmed.
   - [`supabase/migrations/202610190004_admin_email_allowlist.sql`](./supabase/migrations/202610190004_admin_email_allowlist.sql) grants admin access only to the verified `info.mehmaneasy@gmail.com` account.
   - [`supabase/migrations/202610190005_email_auth_and_host_access.sql`](./supabase/migrations/202610190005_email_auth_and_host_access.sql) allows authenticated accounts to host and book without email confirmation, while preserving Google-only admin promotion.
   - [`supabase/migrations/202610230001_public_property_map_pins.sql`](./supabase/migrations/202610230001_public_property_map_pins.sql) adds public property map pins.
   - [`supabase/migrations/202610240001_host_licenses_experiences_booking_authority.sql`](./supabase/migrations/202610240001_host_licenses_experiences_booking_authority.sql) adds private tourism-license IDs, admin-managed experiences, and host/guest-only booking actions.
   - [`supabase/migrations/202610240002_classic_stay_tier.sql`](./supabase/migrations/202610240002_classic_stay_tier.sql) renames the Gold collection to Classic.
   - [`supabase/migrations/202610240003_public_map_and_discovery_media.sql`](./supabase/migrations/202610240003_public_map_and_discovery_media.sql) backfills available public pins, sends active listings without coordinates back for host updates, and enables admin-managed collection and destination cover images.
   - [`supabase/migrations/202611260001_calendar_sync.sql`](./supabase/migrations/202611260001_calendar_sync.sql) adds host calendar connections and blocks booking requests that overlap imported calendar events.
   - [`supabase/migrations/202611260002_listing_workspace.sql`](./supabase/migrations/202611260002_listing_workspace.sql) adds listing pricing, availability, stay rules, and booking-price calculations.
   - [`supabase/migrations/202612020001_host_payouts.sql`](./supabase/migrations/202612020001_host_payouts.sql) adds host payout-account review and manually recorded payouts and transfers.
   - [`supabase/migrations/202612020002_manual_booking_payment_review.sql`](./supabase/migrations/202612020002_manual_booking_payment_review.sql) adds UPI payment reports, admin review/refund records, and the host-approval payment gate.
   - [`supabase/migrations/202612060001_fix_payment_verification_status.sql`](./supabase/migrations/202612060001_fix_payment_verification_status.sql) fixes admin verification so a successful review records the allowed `verified` payment-submission status.
   - [`supabase/migrations/202612060002_payment_screenshot_and_utr_validation.sql`](./supabase/migrations/202612060002_payment_screenshot_and_utr_validation.sql) accepts either a 12-digit UPI UTR or a private payment screenshot.
2. In **Authentication → URL Configuration**, set the Site URL to `https://mehmaneasy-three.vercel.app` and add `http://localhost:3000/**` and `https://mehmaneasy-three.vercel.app/**` to the redirect allowlist. Google OAuth returns to `/auth/callback`.
3. In **Authentication → Sign In / Providers**, keep Email enabled and turn **Confirm email** off for this test phase. This lets email/password sign-up create a usable session immediately; it does not prove mailbox ownership. Configure Google with a Google Cloud **Web application** OAuth client. Add Supabase's Google callback URL as an authorized redirect URI in Google Cloud, then put the client ID and client secret into Supabase's Google provider settings. Never add the client secret to `.env.local`, frontend code, or a `NEXT_PUBLIC_*` variable. The current Google consent screen is in **Testing**; only listed test users can use Google sign-in until the app is published and any required verification is completed.
4. Copy `.env.local.example` to `.env.local` if you do not already have one. Set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPPORT_EMAIL` (optional; defaults to `info.mehmaneasy@gmail.com` for the support queue)
   - `GMAIL_EMAIL`, `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, and `GMAIL_OAUTH_REFRESH_TOKEN` for Gmail API notifications
   - `MAINTENANCE_ADMIN_EMAIL` and `MAINTENANCE_ADMIN_PASSWORD` for the separate developer-only maintenance controls
   - `MAINTENANCE_SESSION_SECRET` to a randomly generated secret of at least 32 characters (for example, `openssl rand -base64 48`)
   - `SUPABASE_SERVICE_ROLE_KEY` as a server-only variable for private payment screenshot uploads, temporary admin/guest screenshot links, and developer maintenance controls
   - `NEXT_PUBLIC_APP_URL`
   - `NEXT_PUBLIC_TAWK_PROPERTY_ID` and `NEXT_PUBLIC_TAWK_WIDGET_ID` (optional; default to the supplied Tawk.to widget)
   Configure the same four maintenance variables in the production host's server environment. Never use a `NEXT_PUBLIC_` prefix for them, expose them to browser code, or commit their values. Rotate the maintenance password shared in the conversation before setting the server value. Developer maintenance sign-in is independent of Supabase customer/admin authentication and uses an HTTP-only, signed session cookie.
5. The migrations create the tables, RLS policies, role/verification functions, and the Storage bucket/policies. They contain no service-role key.
6. Sign in to the admin account using Google. The exact `info.mehmaneasy@gmail.com` account receives `admin` only when Supabase confirms its Google identity; password-only sign-up cannot claim the admin role.
7. SMTP is not needed for email/password sign-up while **Confirm email** is off. The Gmail OAuth variables are for app-side notifications only; they do not configure Supabase Auth's email sender.

Guest questions are saved to Supabase and appear in the admin support queue even when email notifications are not configured. Gmail API notifications use a Google OAuth refresh token with the `https://www.googleapis.com/auth/gmail.send` scope. Enable the Gmail API, grant that scope for the sender account, and store all OAuth values in server-only secrets. In Google's external OAuth consent screen testing mode, refresh tokens expire after seven days; production use requires the OAuth app to be published and any required Google verification completed. Email delivery and inbox placement cannot be guaranteed.
The Tawk.to widget delivers live chats to the account's Tawk.to inbox; add the admin/team as agents in Tawk.to to receive and reply to those chats. This widget identifier is public embed configuration, not an API secret.

## Local development

```bash
npm install
npm run dev
```

For isolated staging work, configure `.env.staging.local` and run `npm run dev:staging`; it targets the staging Supabase project and uses port 3010 for the local OAuth callback.

Production build:

```bash
npm run build
npm run start
```

## Host, moderation, and payment-free booking workflow

1. Register as a host using email/password or Google sign-in, then sign in.
2. Submit a stay with at least three photos.
3. An administrator signs in and opens `/admin` to approve or reject the listing with review notes.
4. Only approved and active stays are shown in public discovery.
5. A verified guest requests a future stay on a nightly-priced listing. The server calculates the booking total and its 70/30 split; a request does not reserve the dates until the host confirms it.
6. The guest pays the 70% deposit manually to the admin using the displayed UPI ID and amount. They return to the site and submit either the 12-digit UPI UTR or a JPG/PNG/WebP payment screenshot (up to 4 MB). A report is not proof of payment.
7. An admin checks the receiving account and verifies or requests a correction to the payment report. Only after verification can the host confirm or decline the request. The remaining 30% is due at check-in; the site does not collect or transfer money automatically.
8. Hosts receive booking details except the guest's mobile number. Admins can view the full guest contact details. Private property addresses and participant contact details are available only to the relevant booking participants and admins according to the booking state.
9. When server-side Gmail API OAuth is configured, booking creation, payment review, and booking decisions send role-specific notifications. The guest receives a confirmation email only after the host confirms. Email delivery and inbox placement depend on provider configuration and cannot be guaranteed.
10. Hosts can submit payout bank details for admin verification. Admins record received funds and external bank transfers manually. Hosts can import external calendar feeds; the site also provides a public availability calendar feed.

Public property data does not contain the full address, postal code, host email, or exact coordinates. Those fields live in `property_private` and are available only to the owner and admins. Editing listing details sends the stay back for review.
Hosts can optionally store a tourism license ID, visible only to the listing owner and admins. Hosts must place an exact pin that appears on the public stay map; the full street address remains private. Admins assign the Easy, Royal, or Classic collection when approving a property. In the **Home page images** tab at `/admin`, admins can upload collection and destination images from desktop or mobile, paste image URLs, add destinations, rename or delete existing destinations, and save changes. The home page reads the saved destination list dynamically. Admins can also publish experience listings there. The separate developer can open the restricted availability controls by selecting the footer tagline, then enable maintenance mode with a visitor-facing message or turn it off. Maintenance mode keeps public browsing available and blocks only login and sign-up attempts; the entered message is shown on those authentication flows. The footer control asks for the developer credentials each time it is opened.

## Current limits and migration notes

- There is no card or net-banking payment gateway, automatic settlement, or automatic host payout. UPI deposits and host bank transfers are handled manually and require admin verification/recording. Taxes and platform fees are not included in the booking total.
- Calendar import and the public calendar feed are implemented, but provider-specific sync behavior still needs authenticated staging verification. Booking emails depend on server-side Gmail API OAuth configuration; delivery and spam classification are not guaranteed. SMS, WhatsApp, and reviews are not implemented.
- Google sign-in is restricted to the OAuth consent screen's listed test users while its publishing status is **Testing**. Add each tester's email there or complete Google's app/domain verification before opening Google sign-in to all users.
- Legacy Firebase/MongoDB accounts and property data have **not** been migrated. Existing users must create/confirm a Supabase account. Existing property data needs a deliberate export/import after its source database is reachable; do not assume the old MongoDB listings are present in Supabase.
- Disabling email confirmation makes account creation simpler for testing but does not verify mailbox ownership. Re-enable it before production if email ownership is a trust requirement, and use a transactional email provider with a domain you control.
- The `functions/` directory and Firebase project files are legacy; the Next.js web app no longer uses Firebase for sign-in, listing data, or image uploads.

## Key safety

A privileged Supabase key was shared in chat during setup. Rotate/revoke it in the Supabase dashboard before using it elsewhere, then set the replacement as `SUPABASE_SERVICE_ROLE_KEY` in the server-only environment if maintenance controls need it. The browser only receives the Supabase project URL and publishable key.
