# Tobbyshmurda Mall

A Nigeria-first multi-vendor marketplace for new and fairly used goods, specialist spare parts, foodstuffs, and bars/restaurants.

## Project defaults

- Nigeria first; international expansion later.
- Individuals and registered businesses can apply to sell, subject to verification.
- Seller-managed fulfilment and platform-managed delivery with verified rider applications, assignment and proof-of-delivery workflows are implemented; live operations still require acceptance testing.
- Paystack is the first payment provider. Live credentials and end-to-end payment testing are still required.
- All launch departments are included in the catalogue; specialist workflows are being rolled out in phases.
- Free or lowest-cost infrastructure is preferred initially.
- Non-food products must be classified as New or Fairly Used. Foodstuffs use quantity, unit and stock instead.

## Stack

- Next.js 15 App Router, React 19 and TypeScript
- Supabase Postgres, Auth and Storage
- `@supabase/ssr` and `@supabase/supabase-js`
- Cloudflare Workers deployment via OpenNext

## Implemented

- Responsive storefront with ten departments, product search, filters, product detail, saved items and cart interactions.
- Customer email/password authentication.
- Vendor application and private verification-document upload; vendor activation requires admin review.
- Verified-vendor Seller Studio with category-aware product creation, moderation queue, image upload, food quantity/unit and retail/wholesale fields, and spare-parts compatibility metadata.
- Admin vendor and product moderation.
- Dedicated Mall Supabase database with 15 core tables, row-level security, 10 departments and 35 starter categories.
- Private vendor-verification and delivery-proof storage buckets.
- Server-side checkout order creation, Paystack initialization, verification and signed webhook processing.
- Atomic stock deduction after verified payment; stock conflicts are escalated as disputed orders rather than silently fulfilled.
- Idempotent checkout and server-only payment finalization/refund operations.
- Admin order review and full-refund handling for eligible disputed orders.
- Seller-managed fulfilment workspace with carrier/tracking details and private proof-of-delivery requirement.
- Rider applications with private identity-document upload, admin verification, platform-delivery assignment, rider-only assignment access, status transitions and private delivery proof.
- Private spare-parts fitment enquiries: customers can send vehicle/device details to the verified listing vendor, vendors can reply in Seller Studio, and customers can track replies from their account. Enquiries are server-mediated, denied to browser database roles, and limited to five per customer per hour.
- Customer delivery tracking and admin access to time-limited signed proof links.
- CI checks for dependency audit, TypeScript, production build and Cloudflare bundle.

## Not yet production-ready

Do not accept live orders or payments yet. The following remain before public launch:

- Paystack test/live credentials, webhook registration and full end-to-end payment/refund tests.
- Cloudflare account configuration, environment secrets and production deployment.
- Vendor bank verification, marketplace commission rules, subaccounts and payout reconciliation.
- Restaurant-specific menus, availability, modifiers and dedicated food-order workflow.
- Customer support, cancellation/dispute operations and a refund needs-attention workflow.
- Durable rate limiting and stock reservation/expiry for checkout.
- Final cross-role acceptance tests with real test accounts.

The storefront's sample catalogue is demonstration content when no approved active listings exist. Cart and saved items are currently browser-local; account-backed persistence is a future improvement.

## Security and project isolation

The Mall uses its own Supabase project under Tobbyshmurda Tech and does not share infrastructure with Yorùbá Native Speaker. Keep all service-role and payment secrets server-side. Configure the admin allowlist using the server-only `MALL_ADMIN_EMAILS` environment variable. Payment verification, refunds and privileged order-state changes must run only on trusted server code.

See [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md) for environment setup, database state and launch requirements.

## Deployment note

Cloudflare Workers production builds must receive `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as build-time variables. Keep `SUPABASE_SECRET_KEY`, `PAYSTACK_SECRET_KEY`, and `PAYSTACK_WEBHOOK_SECRET` as runtime secrets only; never commit credential values to this repository.
