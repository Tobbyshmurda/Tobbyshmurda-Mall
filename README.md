# Tobbyshmurda Mall

A Nigeria-first, multi-vendor marketplace for new and fairly used merchandise, specialist spare parts, foodstuffs, and bars/restaurants.

## Project defaults

- Nigeria first; international expansion later.
- Individuals and businesses may register as vendors, subject to verification.
- Support platform-supported and seller-managed delivery.
- Payment provider shortlist: Paystack or Flutterwave.
- Build all departments and launch in phases.
- Free or lowest-cost infrastructure initially.

## Technology foundation

- Next.js App Router
- React
- TypeScript
- Custom responsive design system
- Lucide icons

## Local development

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Current implementation stage

The initial storefront foundation includes responsive navigation, department discovery, product search, New/Fairly Used filters, sample product cards, saved-item interactions, a local cart interaction, product detail modal, and same-category recommendations.

The displayed products are demonstration catalogue data. Authentication, persistent carts, vendor onboarding, payments, live inventory, delivery integrations, and database-backed recommendations are not yet connected. Do not accept real orders or payments through this prototype.

## Planned architecture

1. Marketplace foundation and design system.
2. Database, authentication, customer and vendor profiles.
3. Product catalogue, taxonomy, inventory and media storage.
4. Search, filters and category-aware recommendations.
5. Spare-parts compatibility and Request for Parts.
6. Foodstuffs, measurement units and wholesale pricing.
7. Hospitality storefronts, menus and ordering.
8. Checkout, verified payment webhooks, commissions and payouts.
9. Delivery orchestration, tracking and proof of delivery.
10. Admin operations, moderation, analytics, security and production QA.

## Security and deployment

Secrets must be stored in deployment environment variables, never committed to Git. Payment processing must be server-side with provider verification and signed webhooks. Production launch requires database policies, rate limiting, vendor verification, dispute/refund workflows, privacy and regulatory review, and end-to-end tests.

See project issues and implementation notes as the backend phases are added.

## Backend foundation

- `supabase/schema.sql` defines the first marketplace schema with Row Level Security.
- `supabase/seed.sql` inserts the ten launch departments.
- `docs/BACKEND_SETUP.md` explains how to create a dedicated Mall Supabase project and apply the SQL.
- `.env.example` lists the required public and server-only environment variables.

The database files are committed but have **not** been applied to a live project. The only Supabase project currently visible is for the separate Yorùbá Native Speaker app; it must not be reused. A dedicated Mall project still needs to be created in the correct organization.
