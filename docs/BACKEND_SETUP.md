# Backend setup (Supabase)

Tobbyshmurda Mall now has its own dedicated Supabase project under the Tobbyshmurda Tech organisation. It is separate from the Yorùbá Native Speaker project.

- Project name: Tobbyshmurda Mall
- Project reference: `fxnsbmzzwyfbkhglhpgo`
- Region: `eu-west-1`
- Project URL: `https://fxnsbmzzwyfbkhglhpgo.supabase.co`

## Database state

The marketplace schema and initial seed data have been applied to the dedicated Mall database. It contains 11 core tables, 10 departments and 35 starter categories. Row Level Security is enabled on all 11 core tables.

The storage buckets are:
- `product-images` — public product photos, vendor uploads restricted to verified vendors.
- `vendor-verification` — private seller verification files, scoped to the submitting user.
- `delivery-proofs` — private and server-managed delivery evidence.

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
- Browser clients cannot create or alter orders, payments or fulfilments. Those operations must be implemented in trusted server-side routes with validated stock, prices and signed payment webhooks.

## Remaining before public launch

The live catalogue can read active products from Supabase. Customer sign-in/sign-up and vendor applications are connected. The admin vendor review page and verified-vendor product submission flow are now implemented. Still required: secure admin allowlist configuration, vendor identity/document checks, cart persistence, secure checkout, payment provider selection and webhook verification, refunds/disputes, delivery workflows, restaurant ordering, spare-parts compatibility/request flow, rate limits, legal/privacy review, end-to-end tests and deployment.


## Payment provider decision

Paystack is the first provider selected for implementation, subject to the Mall business account being approved and its live pricing being confirmed before launch.

Why Paystack:
- Its published Nigeria local collection fee is 1.5% + ₦100, capped at ₦2,000; the ₦100 component is waived below ₦2,500.
- Its published international card rate is 3.9% + ₦100 (American Express may be priced differently).
- It supports marketplace-style split settlements through subaccounts and multi-split transactions, allowing one checkout to distribute proceeds among the platform and multiple vendors.
- Its published transfer pricing is ₦10 / ₦25 / ₦50 by transfer band. A separate ₦50 statutory stamp duty applies to qualifying transfers of ₦10,000 or more from a Paystack balance.

Flutterwave also supports multi-vendor subaccount splits, but its published Nigeria local collection rate is 2% plus 7.5% VAT on the processing fee (2.15% effective before other account-specific charges), and its international rate is 4.8%. Paystack is therefore the more economical default for the Nigeria-first launch based on the published rates reviewed.

Official references:
- Paystack pricing: https://paystack.com/pricing
- Paystack split payments: https://paystack.com/docs/payments/split-payments/
- Paystack multi-split payments: https://paystack.com/docs/v2/payments/split-payments/multi-split
- Flutterwave pricing: https://www.flutterwave.com/ng/pricing
- Flutterwave split payments: https://developer.flutterwave.com/docs/split-payments

The application will still need vendor bank-account verification, Paystack subaccount onboarding, a defined platform commission, webhook signature verification, idempotent payment reconciliation, refunds/disputes and tested payout rules before real payments can be enabled. Never trust a browser-supplied price or payment-success redirect.
