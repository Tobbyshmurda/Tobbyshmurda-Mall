# Tobbyshmurda Mall

A Nigeria-first multi-vendor marketplace for new and fairly used goods, specialist spare parts, foodstuffs, and bars/restaurants.

## Project defaults

- Nigeria first; international expansion later.
- Individuals and businesses can apply to sell, subject to verification.
- Platform-supported and seller-managed delivery.
- Paystack selected as the first payment integration after comparing published Nigeria fees and marketplace split-payment support.
- All launch departments included; rollout phased.
- Free or lowest-cost infrastructure initially.
- Non-food products must be classified as New or Fairly Used. Foodstuffs use quantity and unit instead.

## Stack

- Next.js 15 App Router, React 19 and TypeScript
- Supabase Postgres, Auth and Storage
- `@supabase/ssr` and `@supabase/supabase-js`
- Lucide icons and a custom responsive design system

## Local development

Node.js 22.19 or newer:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Implemented

- Responsive marketplace storefront and ten departments.
- Product search, New/Fairly Used filters, sample catalogue fallback and live active-product loading from the Mall Supabase project.
- Product details, saved-item and in-memory cart interactions.
- Customer email/password sign-up and sign-in.
- Vendor application form with optional private government ID / CAC document upload; applications are created with pending verification status.
- Restricted admin vendor-review and product-moderation pages, protected by a server-side email allowlist.
- Verified-vendor Seller Studio with category-aware product submission, separate retail/wholesale pricing, food quantity/unit and stock fields, spare-parts compatibility, image upload and moderation queue.
- Supabase database foundation with 11 tables and Row Level Security.
- Ten departments and 35 starter categories.
- Product image, private vendor verification and private delivery-proof storage buckets.
- CI workflow for type-check and production build.

## Not yet production-ready

The storefront is still in a build phase. The fallback catalogue is demo content when no approved active products exist. Cart and saved items are currently local-only. Cart and saved items are currently local-only. Payment processing, trusted checkout, delivery tracking, dispute/refund handling, restaurant order workflow and complete spare-parts compatibility/request system are not yet implemented. Admin access still needs the administrator email allowlist configured in the hosting environment. Do not accept real orders or payments until those are implemented and end-to-end tested.

## Security

The Mall uses its own Supabase project under Tobbyshmurda Tech and does not share infrastructure with Yorùbá Native Speaker. Secrets belong only in server-side environment variables. Payment verification and all order-state changes must run on trusted server code. Review the RLS policies and storage rules before each production feature is added.

See `docs/BACKEND_SETUP.md` for the live backend configuration and remaining launch steps.


## Hosting

The project is prepared for Cloudflare Workers via OpenNext. The free tier is suitable for a tested preview only (100,000 requests/day, 10 ms CPU per invocation). The paid Workers plan starts at US$5/month and is the recommended low-cost production starting point after runtime testing. No paid hosting plan has been activated. See `docs/BACKEND_SETUP.md` for deployment steps and the reasons Vercel Hobby and Render Free are not suitable for a commercial production marketplace.
