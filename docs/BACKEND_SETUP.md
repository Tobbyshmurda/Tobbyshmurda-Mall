# Backend setup (Supabase)

Tobbyshmurda Mall now has its own dedicated Supabase project under the Tobbyshmurda Tech organisation. It is separate from the Yorùbá Native Speaker project.

- Project name: Tobbyshmurda Mall
- Project reference: `fxnsbmzzwyfbkhglhpgo`
- Region: `eu-west-1`
- Project URL: `https://fxnsbmzzwyfbkhglhpgo.supabase.co`

## Database state

The marketplace schema and initial seed data have been applied to the dedicated Mall database. For a fresh Mall environment, apply `supabase/schema.sql` and then `supabase/seed.sql`; the schema file includes the current checkout/payment functions. The timestamped files in `supabase/migrations/` document incremental changes already applied to the existing Mall project—do not replay them after applying the complete baseline schema. It contains 15 core tables, 10 departments and 35 starter categories. Row Level Security is enabled on all 14 core tables; payment, refund, rider, delivery-assignment and spare-parts fitment-enquiry records are server-managed.

The storage buckets are:
- `product-images` — public product photos, vendor uploads restricted to verified vendors.
- `vendor-verification` — private seller and rider identity documents (JPG, PNG, WebP and PDF up to 10 MB), scoped to the submitting user.
- `delivery-proofs` — private and server-managed delivery evidence.

Rider identity documents are stored in the private `vendor-verification` bucket under a separate `rider/` path. The upload API checks file signatures as well as declared MIME types; admin review links are short-lived signed URLs. Rider assignment and rider delivery-state changes use service-role-only atomic database procedures. Spare-parts fitment requests are stored in `part_fitment_requests`, with RLS enabled and an explicit deny policy for browser roles; authenticated server routes validate the customer or verified vendor before reading or writing. Customers use `/api/fitment-requests` and `/account/fitment-requests`; verified vendors use `/api/vendor/fitment-requests` and `/vendor/fitment-requests`. The customer API enforces a five-enquiry-per-hour per-account limit atomically with a per-customer advisory lock and a service-role-only database function, so simultaneous requests cannot bypass the cap.

## Local environment

Copy `.env.example` to `.env.local`. The public project URL and publishable key are already filled in. Do not add a Supabase secret key or payment-provider secrets to any `NEXT_PUBLIC_*` variable or commit real secrets to Git.

## Authentication URL configuration

In Supabase Dashboard → Authentication → URL Configuration:
- Set the Site URL to the deployed Mall domain when one is selected.
- Add `http://localhost:3000/account` to Redirect URLs for local development.
- Add the production account URL after the Mall frontend is deployed.

Add the administrator's exact sign-in email(s), comma-separated, to the server-only `MALL_ADMIN_EMAILS` environment variable. The restricted review dashboard is at `/admin/vendors`; it uses the server-only `SUPABASE_SECRET_KEY` and will reject all users not on that allowlist. Do not place the secret key in a `NEXT_PUBLIC_*` variable.

Email confirmation should remain enabled. The account page supports email/password sign-up and sign-in, then lets a signed-in customer submit a vendor application. Vendor applications begin pending and require a separate review before product publishing is allowed.

## Important data rules

- All prices are stored as integer kobo.
- The launch currency is NGN.
- Non-food products must have condition `new` or `fairly_used`.
- Foodstuffs must have a quantity and unit (kg, basket, crate, 50kg bag, etc.) and must not use the condition field.
- Vendors cannot approve themselves or publish directly; only verified vendors can submit products for review.
- Browser clients cannot directly create or alter orders, payments or fulfilments. Checkout creates an order through an authenticated, idempotent database function; the server calculates prices from live product records and initializes Paystack. Successful payments are reconciled through a signed webhook or authenticated Paystack verification.

## Remaining before public launch

The live catalogue can read active products from Supabase. Customer sign-in/sign-up and vendor applications are connected. Applicants may upload a private government ID or CAC document; administrators receive a short-lived signed link for review. The admin vendor review and product moderation pages are implemented, along with verified-vendor product submission, review notes, retail/wholesale prices, food unit and stock fields, spare-parts compatibility details and vendor resubmission of rejected listings. Implemented in this phase: persistent browser cart and saved products; a checkout page with delivery details; authenticated, idempotent order creation that recalculates prices and validates stock; server-side Paystack transaction initialization; an authenticated return-verification endpoint; timestamped Paystack webhook signature verification with legacy-header fallback; and idempotent payment reconciliation that deducts stock only after successful payment. If stock is exhausted between checkout and payment confirmation, the order is marked disputed for manual refund review rather than silently fulfilled. Implemented in the latest phase: a restricted administrator order dashboard (`/admin/orders`); admin-only full-refund initiation for disputed orders (`POST /api/admin/refunds`); refund lifecycle tracking and Paystack refund webhook reconciliation, including safe retry after a provider-declared failed refund; vendor order workspace (`/vendor/orders`) with server-validated delivery-state transitions, carrier/tracking capture, private proof-of-delivery upload, and one fulfilment record per seller on paid multi-vendor orders. Still required before launch: configure and test Paystack test/live credentials and webhook signing secrets; test payment failures, retries, duplicate events, refund outcomes and stock conflicts end-to-end; add customer support workflows; configure admin allowlist in hosting; complete vendor identity/document checks; vendor payout/subaccount onboarding and commission rules; platform-managed delivery assignment and rider workflows have an initial implementation (`/rider/apply`, `/rider/deliveries`, `/admin/deliveries`) with private rider ID uploads, admin verification, atomic assignment and delivery-state procedures, file-signature validation and assignment-scoped rider access; these still need role-based acceptance testing and live operational procedures; restaurant menu/order flows; durable platform-wide abuse/rate limits (the fitment API has a per-account hourly cap); legal/privacy review; full end-to-end tests; and deployment.


## Payment provider decision

Paystack is the first provider selected for implementation, subject to the Mall business account being approved and its live pricing being confirmed before launch.

Why Paystack:
- Its published Nigeria local collection fee is 1.5% + ₦100, capped at ₦2,000; the ₦100 component is waived below ₦2,500.
- Its published international card rate is 3.9% + ₦100 (American Express may be priced differently).
- It supports marketplace-style split settlements through subaccounts and multi-split transactions, allowing one checkout to distribute proceeds among the platform and multiple vendors.
- Its published transfer pricing is ₦10 / ₦25 / ₦50 by transfer band.

Flutterwave also supports multi-vendor subaccount splits, but its published Nigeria local collection rate is 2% plus 7.5% VAT on the processing fee (2.15% effective before other account-specific charges), and its international rate is 4.8%. Paystack is therefore the more economical default for the Nigeria-first launch based on the published rates reviewed.

Official references:
- Paystack pricing: https://paystack.com/pricing
- Paystack split payments: https://paystack.com/docs/payments/split-payments/
- Paystack multi-split payments: https://paystack.com/docs/v2/payments/split-payments/multi-split
- Flutterwave pricing: https://www.flutterwave.com/ng/pricing
- Flutterwave split payments: https://developer.flutterwave.com/docs/split-payments

The application now includes server-side transaction initialization (`POST /api/checkout`), authenticated transaction verification (`GET /api/paystack/verify`), the Paystack return page (`/checkout/complete`), timestamped webhook-signature validation (`POST /api/paystack/webhook`, with legacy `X-Paystack-Signature` fallback while the API secret remains active), and idempotent payment reconciliation. The checkout and reconciliation RPCs are callable only by the Supabase service role; the server derives the customer ID from the authenticated session. It still needs vendor bank-account verification, Paystack subaccount onboarding, a defined platform commission, customer refund-request workflows, chargeback/dispute handling and tested payout rules before real payments can be enabled. Use the Paystack API secret only on the server. Configure the separate webhook signing secret (the `whsec_` value) in `PAYSTACK_WEBHOOK_SECRET`; test and live modes have different signing secrets. Verify the timestamped `Paystack-Signature` against the raw request body before processing any webhook. Never trust a browser-supplied price or payment-success redirect.


## Hosting and deployment

The repository is prepared for Cloudflare Workers using the OpenNext adapter for the existing Next.js 15 App Router application. This avoids using Vercel Hobby for a commercial marketplace: Vercel's terms restrict Hobby to personal or non-commercial use.

Cloudflare's Workers Free tier includes 100,000 requests per day but limits each invocation to 10 ms of CPU time. Use it only for an early preview after runtime compatibility testing. Cloudflare Workers Paid starts at US$5/month and includes 10 million requests and 30 million CPU milliseconds monthly; this is the preferred low-cost production starting point, with usage beyond included allowances billed separately. No paid Cloudflare plan has been activated.

Render Free is also unsuitable for a production storefront: free web services spin down after 15 minutes without traffic and take about a minute to wake. It remains an option for a temporary preview only.

### Cloudflare deployment steps

1. Connect the GitHub repository `Tobbyshmurda/Tobbyshmurda-Mall` to Cloudflare Workers Builds, or authenticate Wrangler locally.
2. Keep the Worker name `tobbyshmurda-mall`.
3. Build with `npm run build:cloudflare`; preview with `npm run preview:cloudflare`.
4. Deploy with `npm run deploy:cloudflare` after a successful preview.
5. Configure the environment variables from `.env.example` in Cloudflare as appropriate. Store Supabase secret, admin allowlist and Paystack keys as secrets, not plaintext public variables.
6. Configure the Mall domain and the Supabase Auth Site URL / Redirect URLs after the domain is assigned.

The standard Next.js production build and TypeScript check run in GitHub Actions. CI also builds the Cloudflare Worker bundle to detect adapter incompatibilities before deployment.
