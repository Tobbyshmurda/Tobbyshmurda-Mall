-- Secure rider onboarding and platform-managed delivery assignment.
create table if not exists public.rider_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  state text not null,
  city text not null,
  vehicle_type text not null check (vehicle_type in ('motorcycle','car','van','bicycle','other')),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','under_review','verified','rejected','suspended')),
  verification_notes text,
  verification_document_path text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delivery_assignments (
  id uuid primary key default gen_random_uuid(),
  fulfilment_id uuid not null unique references public.fulfilments(id) on delete cascade,
  rider_id uuid not null references public.rider_profiles(id),
  assigned_by uuid not null references auth.users(id),
  status text not null default 'assigned'
    check (status in ('assigned','picked_up','in_transit','delivered','failed','returned')),
  assigned_at timestamptz not null default now(),
  picked_up_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  proof_of_delivery_path text,
  rider_note text,
  updated_at timestamptz not null default now()
);

create index if not exists rider_profiles_verification_idx
  on public.rider_profiles(verification_status, state, city);
create index if not exists delivery_assignments_rider_status_idx
  on public.delivery_assignments(rider_id, status, assigned_at desc);

alter table public.rider_profiles enable row level security;
alter table public.delivery_assignments enable row level security;

create policy "Rider profiles are server-managed"
  on public.rider_profiles for all to anon, authenticated
  using (false) with check (false);
create policy "Delivery assignments are server-managed"
  on public.delivery_assignments for all to anon, authenticated
  using (false) with check (false);
