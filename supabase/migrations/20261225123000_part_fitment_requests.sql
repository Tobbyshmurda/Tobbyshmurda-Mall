-- Private, server-mediated vehicle and device fitment enquiries.
create table if not exists public.part_fitment_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  vendor_id uuid not null references public.vendor_profiles(id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('automobile','motorcycle','phone','laptop','other')),
  make text not null check (char_length(make) between 1 and 100),
  model text not null check (char_length(model) between 1 and 120),
  model_year integer check (model_year is null or model_year between 1950 and 2100),
  engine_or_variant text check (engine_or_variant is null or char_length(engine_or_variant) <= 120),
  part_number text check (part_number is null or char_length(part_number) <= 120),
  message text check (message is null or char_length(message) <= 1500),
  status text not null default 'open' check (status in ('open','answered','closed')),
  vendor_response text check (vendor_response is null or char_length(vendor_response) <= 2000),
  responded_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists part_fitment_requests_customer_idx on public.part_fitment_requests(customer_id, created_at desc);
create index if not exists part_fitment_requests_vendor_idx on public.part_fitment_requests(vendor_id, status, created_at desc);
create index if not exists part_fitment_requests_product_idx on public.part_fitment_requests(product_id);
alter table public.part_fitment_requests enable row level security;
revoke all on public.part_fitment_requests from public, anon, authenticated;
grant all on public.part_fitment_requests to service_role;
