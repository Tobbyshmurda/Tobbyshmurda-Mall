# Backend setup (Supabase)

The repository contains a database foundation, but it is not connected to a live database yet.

## Important project separation

Create a **new Supabase project dedicated to Tobbyshmurda Mall**. Do not reuse the Yorùbá Native Speaker project. The existing Supabase connection found during setup belongs to that separate app and is currently inactive.

## Apply the database schema

1. Create the Mall project in your Supabase organization.
2. Open **SQL Editor** in that project.
3. Run the contents of `supabase/schema.sql`.
4. Confirm that the tables exist and that Row Level Security is enabled on every public table.
5. Add the environment variables from `.env.example` to local development and the eventual hosting provider.

## Core data rules

- All prices are stored as integer kobo to avoid floating-point currency errors.
- The marketplace currency is NGN for the Nigeria-first launch.
- Products outside Foodstuffs must have condition `new` or `fairly_used`.
- Foodstuffs must have a quantity and unit (for example kg, basket, crate, or 50kg bag) and must not use the condition field.
- Vendor applications start as `pending`. Only verified vendors may create or update live catalogue products.
- Payment secrets and privileged database keys must remain server-side.
- Orders, payments and fulfilments cannot be written directly by browser clients. Trusted server routes must validate prices, stock, vendor eligibility and payment webhooks.

## Tables included

Profiles, departments, categories, vendor profiles, products, product images, customer addresses, orders, order items, payments and fulfilments.

## Not yet implemented

This schema is a foundation, not a production launch. The application still needs Supabase SSR client setup, sign-up/sign-in screens, vendor application and admin verification flows, private image storage policies, trusted checkout routes, payment provider integration, stock reservation, delivery workflows, migrations and end-to-end tests. Do not accept real payments or orders until these are completed and tested.
