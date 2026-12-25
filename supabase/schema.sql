-- Tobbyshmurda Mall: initial marketplace database foundation.
-- Apply in the Supabase SQL Editor after creating a dedicated Mall project.
-- Never apply this to the Yorùbá Native Speaker project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  department_slug text not null references public.departments(slug),
  slug text not null,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique (department_slug, slug)
);

create table if not exists public.vendor_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  business_name text not null,
  business_type text not null default 'individual'
    check (business_type in ('individual', 'registered_business')),
  phone text not null,
  state text not null,
  city text not null,
  address text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'under_review', 'verified', 'rejected', 'suspended')),
  verification_notes text,
  verification_document_path text,
  verification_document_name text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles(id),
  category_id uuid not null references public.categories(id),
  department_slug text not null references public.departments(slug),
  name text not null,
  slug text not null,
  description text not null,
  brand text,
  compatibility_details jsonb check (compatibility_details is null or jsonb_typeof(compatibility_details) = 'object'),
  condition text check (condition in ('new', 'fairly_used')),
  price_kobo bigint not null check (price_kobo > 0),
  compare_at_price_kobo bigint check (compare_at_price_kobo is null or compare_at_price_kobo > price_kobo),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  food_quantity numeric(12,3) check (food_quantity is null or food_quantity > 0),
  food_unit text,
  sale_mode text not null default 'retail' check (sale_mode in ('retail', 'wholesale', 'both')),
  minimum_order_quantity numeric(12,3) not null default 1 check (minimum_order_quantity > 0),
  wholesale_price_kobo bigint check (wholesale_price_kobo is null or wholesale_price_kobo > 0),
  wholesale_minimum_quantity numeric(12,3) check (wholesale_minimum_quantity is null or wholesale_minimum_quantity > 0),
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'active', 'rejected', 'archived')),
  moderation_notes text,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, slug),
  constraint product_wholesale_fields_by_sale_mode check (
    (sale_mode = 'both' and wholesale_price_kobo is not null and wholesale_minimum_quantity is not null)
    or (sale_mode <> 'both' and wholesale_price_kobo is null and wholesale_minimum_quantity is null)
  ),
  constraint product_condition_by_department check (
    (department_slug = 'foodstuffs' and condition is null and food_quantity is not null and food_unit is not null)
    or
    (department_slug <> 'foodstuffs' and condition is not null and food_quantity is null and food_unit is null)
  )
);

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

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, storage_path)
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  state text not null,
  city text not null,
  address_line text not null,
  landmark text,
  delivery_instructions text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references auth.users(id),
  delivery_address jsonb not null,
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo >= 0),
  platform_fee_kobo bigint not null default 0 check (platform_fee_kobo >= 0),
  total_kobo bigint not null check (total_kobo > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'paid', 'processing', 'partially_fulfilled', 'shipped', 'delivered', 'cancelled', 'refunded', 'disputed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id),
  vendor_id uuid not null references public.vendor_profiles(id),
  product_name_snapshot text not null,
  condition_snapshot text check (condition_snapshot in ('new', 'fairly_used')),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price_kobo bigint not null check (unit_price_kobo > 0),
  line_total_kobo bigint not null check (line_total_kobo > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  provider text not null check (provider in ('paystack', 'flutterwave')),
  provider_reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'initialized'
    check (status in ('initialized', 'pending', 'successful', 'failed', 'reversed', 'refunded')),
  verified_at timestamptz,
  provider_payload jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.fulfilments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  vendor_id uuid not null references public.vendor_profiles(id),
  delivery_mode text not null check (delivery_mode in ('platform', 'seller')),
  carrier_name text,
  tracking_reference text,
  status text not null default 'pending'
    check (status in ('pending', 'ready_for_pickup', 'in_transit', 'delivered', 'failed', 'returned')),
  dispatched_at timestamptz,
  delivered_at timestamptz,
  proof_of_delivery_path text,
  created_at timestamptz not null default now()
);

create index if not exists products_public_browse_idx
  on public.products (department_slug, status, created_at desc);
create index if not exists products_vendor_idx
  on public.products (vendor_id, status);
create index if not exists orders_customer_idx
  on public.orders (customer_id, created_at desc);
create index if not exists order_items_vendor_idx
  on public.order_items (vendor_id, order_id);
create index if not exists fulfilments_order_idx
  on public.fulfilments (order_id, status);
create index if not exists customer_addresses_user_idx on public.customer_addresses(user_id);
create index if not exists fulfilments_vendor_idx on public.fulfilments(vendor_id);
create index if not exists order_items_order_idx on public.order_items(order_id);
create index if not exists order_items_product_idx on public.order_items(product_id);
create index if not exists payments_order_idx on public.payments(order_id);
create unique index if not exists payments_one_active_attempt_per_order
  on public.payments(order_id)
  where status in ('initialized', 'pending');
create index if not exists products_category_idx on public.products(category_id);
create index if not exists products_reviewed_by_idx on public.products(reviewed_by);

-- Keep category and product department assignments consistent.
create or replace function public.check_product_category_department()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.categories c
    where c.id = new.category_id
      and c.department_slug = new.department_slug
  ) then
    raise exception 'Product category must belong to the selected department';
  end if;
  return new;
end;
$$;

drop trigger if exists products_category_department_guard on public.products;
create trigger products_category_department_guard
before insert or update of category_id, department_slug
on public.products
for each row execute function public.check_product_category_department();

-- Profiles are created automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- The trigger can invoke this function; client roles cannot call it directly.
revoke all on function public.handle_new_user() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.categories enable row level security;
alter table public.vendor_profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.fulfilments enable row level security;

-- Explicit deny-all browser policy: payment records and provider payloads are server-only.
create policy "Payments are server-only" on public.payments
for all to anon, authenticated using (false) with check (false);

-- Public catalogue reads only expose active departments/categories and active products.
create policy "Active departments are public" on public.departments
for select to anon, authenticated using (is_active = true);
create policy "Active categories are public" on public.categories
for select to anon, authenticated using (is_active = true);
create policy "Public products and vendor-owned drafts are visible" on public.products
for select to anon, authenticated using (
  status = 'active'
  or exists (select 1 from public.vendor_profiles v
    where v.id = vendor_id and v.user_id = (select auth.uid()))
);
create policy "Verified vendors can create products" on public.products
for insert to authenticated with check (
  status in ('draft', 'pending_review')
  and exists (select 1 from public.vendor_profiles v
    where v.id = vendor_id and v.user_id = (select auth.uid())
      and v.verification_status = 'verified')
);
create policy "Verified vendors can update unsubmitted products" on public.products
for update to authenticated
using (status in ('draft', 'rejected') and exists (
  select 1 from public.vendor_profiles v
  where v.id = vendor_id and v.user_id = (select auth.uid())
    and v.verification_status = 'verified'
))
with check (status in ('draft', 'pending_review') and exists (
  select 1 from public.vendor_profiles v
  where v.id = vendor_id and v.user_id = (select auth.uid())
    and v.verification_status = 'verified'
));
create policy "Vendors delete their drafts and rejected listings" on public.products
for delete to authenticated using (
  status in ('draft', 'rejected') and exists (select 1 from public.vendor_profiles v
    where v.id = vendor_id and v.user_id = (select auth.uid())
      and v.verification_status = 'verified')
);

create policy "Users can view own profile" on public.profiles
for select to authenticated using (id = (select auth.uid()));
create policy "Users can update own profile" on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Users can request vendor profile" on public.vendor_profiles
for insert to authenticated with check (
  user_id = (select auth.uid())
  and verification_status = 'pending'
  and (
    verification_document_path is null
    or (storage.foldername(verification_document_path))[1] = (select auth.uid())::text
  )
);
create policy "Users can view own vendor profile" on public.vendor_profiles
for select to authenticated using (user_id = (select auth.uid()));

create policy "Public and vendor-owned product images are visible" on public.product_images
for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and (
    p.status = 'active'
    or exists (select 1 from public.vendor_profiles v
      where v.id = p.vendor_id and v.user_id = (select auth.uid()))
  ))
);
create policy "Verified vendors can manage own product images" on public.product_images
for insert to authenticated with check (
  exists (select 1 from public.products p join public.vendor_profiles v on v.id = p.vendor_id
    where p.id = product_id and v.user_id = (select auth.uid()) and v.verification_status = 'verified')
);
create policy "Verified vendors can delete own product images" on public.product_images
for delete to authenticated using (
  exists (select 1 from public.products p join public.vendor_profiles v on v.id = p.vendor_id
    where p.id = product_id and v.user_id = (select auth.uid()) and v.verification_status = 'verified')
);

create policy "Users manage own addresses" on public.customer_addresses
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Customers view own orders" on public.orders
for select to authenticated using (customer_id = (select auth.uid()));
create policy "Customers view own order items" on public.order_items
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()))
  or exists (select 1 from public.vendor_profiles v where v.id = vendor_id and v.user_id = (select auth.uid()))
);
create policy "Customers view own payments" on public.payments
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()))
);
create policy "Customers and vendors view fulfilments" on public.fulfilments
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()))
  or exists (select 1 from public.vendor_profiles v where v.id = vendor_id and v.user_id = (select auth.uid()))
);

-- Orders, payment records (including raw provider payloads), and fulfilments are server-managed.
-- No client-side insert/update/select policies for payments.
-- Checkout, payment verification/webhooks, refunds and delivery state transitions
-- must run in trusted server-side code using validated inputs and private secrets.


-- Storage: public product photos; private verification and delivery records.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('vendor-verification', 'vendor-verification', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('delivery-proofs', 'delivery-proofs', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Vendors upload own verification files" on storage.objects
for insert to authenticated with check (
  bucket_id = 'vendor-verification'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Vendors read own verification files" on storage.objects
for select to authenticated using (
  bucket_id = 'vendor-verification'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Vendors delete own verification files" on storage.objects
for delete to authenticated using (
  bucket_id = 'vendor-verification'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Verified vendors upload own product images" on storage.objects
for insert to authenticated with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.vendor_profiles v
    where v.user_id = (select auth.uid()) and v.verification_status = 'verified')
);
create policy "Verified vendors update own product images" on storage.objects
for update to authenticated
using (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.vendor_profiles v
    where v.user_id = (select auth.uid()) and v.verification_status = 'verified')
)
with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.vendor_profiles v
    where v.user_id = (select auth.uid()) and v.verification_status = 'verified')
);
create policy "Verified vendors delete own product images" on storage.objects
for delete to authenticated using (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.vendor_profiles v
    where v.user_id = (select auth.uid()) and v.verification_status = 'verified')
);

-- delivery-proofs remains server-managed; no browser write policy is granted.

 
-- Vendor browser clients must never set trusted moderation fields.
-- Privileged server-side admin routes use the service role and bypass this guard.
create or replace function public.guard_vendor_product_moderation_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'pending_review')
      or new.is_featured is distinct from false
      or new.reviewed_by is not null
      or new.reviewed_at is not null
      or new.moderation_notes is not null then
      raise exception 'Vendor submissions cannot set moderation fields';
    end if;
  else
    if new.is_featured is distinct from old.is_featured
      or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at
      or new.moderation_notes is distinct from old.moderation_notes then
      raise exception 'Only marketplace administrators can change moderation fields';
    end if;
    if new.status not in ('draft', 'pending_review') then
      raise exception 'Vendors cannot publish or reject products';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_vendor_product_moderation_fields() from public, anon, authenticated;

drop trigger if exists products_vendor_moderation_guard on public.products;
create trigger products_vendor_moderation_guard
before insert or update on public.products
for each row execute function public.guard_vendor_product_moderation_fields();

 
-- Checkout/payment additions are included here for fresh one-shot schema setup.
alter table public.orders add column if not exists idempotency_key text;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_idempotency_key_unique'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_idempotency_key_unique unique (customer_id, idempotency_key);
  end if;
end;
$$;

drop function if exists public.create_checkout_order(jsonb,jsonb,text);

create function public.create_checkout_order(
  p_customer_id uuid,
  p_items jsonb,
  p_delivery_address jsonb,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := p_customer_id;
  v_order_id uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity numeric(12,3);
  v_unit_price bigint;
  v_subtotal bigint := 0;
  v_order_number text;
begin
  if coalesce(auth.role(), '') <> 'service_role' or v_customer is null then
    raise exception 'Trusted checkout service required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart must be an array of products' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Cart must contain between 1 and 30 products' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <>
     (select count(distinct value->>'product_id') from jsonb_array_elements(p_items)) then
    raise exception 'Duplicate products must be combined into one cart line' using errcode = '22023';
  end if;
  if jsonb_typeof(p_delivery_address) <> 'object'
    or coalesce(length(trim(p_delivery_address->>'recipient_name')),0) < 2
    or coalesce(length(trim(p_delivery_address->>'phone')),0) < 7
    or coalesce(length(trim(p_delivery_address->>'state')),0) < 2
    or coalesce(length(trim(p_delivery_address->>'city')),0) < 2
    or coalesce(length(trim(p_delivery_address->>'address_line')),0) < 5 then
    raise exception 'A complete delivery address is required' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 12 or length(p_idempotency_key) > 100 then
    raise exception 'A valid checkout idempotency key is required' using errcode = '22023';
  end if;

  select id into v_order_id from public.orders
    where customer_id = v_customer and idempotency_key = p_idempotency_key;
  if v_order_id is not null then return v_order_id; end if;

  v_order_number := 'TSM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.orders (
    order_number, customer_id, delivery_address, subtotal_kobo,
    delivery_fee_kobo, platform_fee_kobo, total_kobo, status, idempotency_key
  ) values (
    v_order_number, v_customer, p_delivery_address, 0, 0, 0, 1, 'awaiting_payment', p_idempotency_key
  ) returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid product in cart' using errcode = '22023';
    end if;
    v_quantity := (v_item->>'quantity')::numeric;
    if v_quantity <= 0 or v_quantity > 10000 or v_quantity <> trunc(v_quantity) then
      raise exception 'Product quantity must be a positive whole number' using errcode = '22023';
    end if;

    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and status = 'active'
      for share;
    if not found then
      raise exception 'A product in your cart is no longer available' using errcode = 'P0002';
    end if;
    if v_quantity < v_product.minimum_order_quantity or v_quantity > v_product.stock_quantity then
      raise exception 'A product quantity is below its minimum or exceeds available stock' using errcode = '22023';
    end if;

    v_unit_price := v_product.price_kobo;
    if v_product.sale_mode in ('wholesale','both')
      and v_product.wholesale_price_kobo is not null
      and v_product.wholesale_minimum_quantity is not null
      and v_quantity >= v_product.wholesale_minimum_quantity then
      v_unit_price := v_product.wholesale_price_kobo;
    end if;

    insert into public.order_items (
      order_id, product_id, vendor_id, product_name_snapshot,
      condition_snapshot, quantity, unit_price_kobo, line_total_kobo
    ) values (
      v_order_id, v_product.id, v_product.vendor_id, v_product.name,
      v_product.condition, v_quantity, v_unit_price,
      round(v_quantity * v_unit_price)::bigint
    );
    v_subtotal := v_subtotal + round(v_quantity * v_unit_price)::bigint;
  end loop;

  if v_subtotal <= 0 then
    raise exception 'Order total is invalid' using errcode = '22023';
  end if;
  update public.orders set subtotal_kobo = v_subtotal, total_kobo = v_subtotal
    where id = v_order_id;
  return v_order_id;
exception
  when unique_violation then
    select id into v_order_id from public.orders
      where customer_id = v_customer and idempotency_key = p_idempotency_key;
    if v_order_id is not null then return v_order_id; end if;
    raise;
end;
$$;

revoke all on function public.create_checkout_order(uuid,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.create_checkout_order(uuid,jsonb,jsonb,text) to service_role;


create or replace function public.finalize_paystack_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_item record;
  v_stock_available boolean := true;
begin
  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_reference
    for update;
  if not found then
    raise exception 'Payment reference not found' using errcode = 'P0002';
  end if;
  if v_payment.status = 'successful' then return true; end if;
  if v_payment.status not in ('pending','initialized') then
    raise exception 'Payment is not eligible for successful reconciliation';
  end if;
  if v_payment.amount_kobo <> p_amount_kobo or v_payment.currency <> p_currency then
    raise exception 'Payment amount or currency mismatch';
  end if;

  perform 1 from public.orders
    where id = v_payment.order_id and status = 'awaiting_payment'
    for update;
  if not found then raise exception 'Order is not awaiting payment'; end if;

  -- This subtransaction prevents partial stock deduction if any line has sold out.
  begin
    for v_item in
      select product_id, quantity from public.order_items
      where order_id = v_payment.order_id and product_id is not null
    loop
      update public.products
        set stock_quantity = stock_quantity - v_item.quantity::integer,
            updated_at = now()
        where id = v_item.product_id
          and stock_quantity >= v_item.quantity
          and status = 'active';
      if not found then
        raise exception 'Stock unavailable at payment confirmation' using errcode = 'P0001';
      end if;
    end loop;
  exception when sqlstate 'P0001' then
    -- Payment has been captured but stock is no longer available. Flag for manual refund.
    update public.payments set status = 'successful', verified_at = now()
      where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now()
      where id = v_payment.order_id;
    return true;
  end;

  update public.payments set status = 'successful', verified_at = now()
    where id = v_payment.id;
  update public.orders set status = 'paid', updated_at = now()
    where id = v_payment.order_id;
  return true;
end;
$$;

revoke all on function public.finalize_paystack_payment(text,bigint,text) from public, anon, authenticated;
grant execute on function public.finalize_paystack_payment(text,bigint,text) to service_role;



-- Paystack refund tracking.
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id),
  provider_refund_reference text not null unique,
  provider_refund_id bigint,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'requested'
    check (status in ('requested','pending','processing','needs_attention','processed','failed')),
  reason text not null,
  initiated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists refunds_status_created_idx on public.refunds(status, created_at desc);
alter table public.refunds enable row level security;

create or replace function public.update_paystack_refund_status(
  p_transaction_reference text,
  p_refund_reference text,
  p_status text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted payment service required' using errcode = '42501';
  end if;
  v_status := case p_status
    when 'pending' then 'pending'
    when 'processing' then 'processing'
    when 'needs-attention' then 'needs_attention'
    when 'processed' then 'processed'
    when 'failed' then 'failed'
    else null
  end;
  if v_status is null then raise exception 'Unsupported refund status'; end if;

  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_transaction_reference
    for update;
  if not found then raise exception 'Original payment not found' using errcode = 'P0002'; end if;

  select * into v_refund from public.refunds
    where payment_id = v_payment.id
    for update;
  if not found then raise exception 'Refund request not found' using errcode = 'P0002'; end if;
  if v_refund.amount_kobo <> p_amount_kobo or v_refund.currency <> p_currency then
    raise exception 'Refund amount or currency mismatch';
  end if;
  if p_refund_reference is not null and p_refund_reference <> '' then
    update public.refunds set provider_refund_reference = p_refund_reference
      where id = v_refund.id;
  end if;

  update public.refunds set status = v_status, updated_at = now(),
    processed_at = case when v_status = 'processed' then now() else processed_at end
    where id = v_refund.id;
  if v_status = 'processed' then
    update public.payments set status = 'refunded' where id = v_payment.id;
    update public.orders set status = 'refunded', updated_at = now() where id = v_payment.order_id;
  elsif v_status = 'failed' then
    update public.payments set status = 'successful' where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now() where id = v_payment.order_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_paystack_refund_status(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.update_paystack_refund_status(text,text,text,bigint,text) to service_role;


-- Paystack refund lifecycle tracking.
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id),
  provider_refund_reference text not null unique,
  provider_refund_id bigint,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency char(3) not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'requested'
    check (status in ('requested','pending','processing','needs_attention','processed','failed')),
  reason text not null,
  initiated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists refunds_status_created_idx on public.refunds(status, created_at desc);
alter table public.refunds enable row level security;

create or replace function public.update_paystack_refund_status(
  p_transaction_reference text,
  p_refund_reference text,
  p_status text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted payment service required' using errcode = '42501';
  end if;
  v_status := case p_status
    when 'pending' then 'pending'
    when 'processing' then 'processing'
    when 'needs-attention' then 'needs_attention'
    when 'processed' then 'processed'
    when 'failed' then 'failed'
    else null
  end;
  if v_status is null then raise exception 'Unsupported refund status'; end if;

  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_transaction_reference
    for update;
  if not found then raise exception 'Original payment not found' using errcode = 'P0002'; end if;

  select * into v_refund from public.refunds
    where payment_id = v_payment.id
    for update;
  if not found then raise exception 'Refund request not found' using errcode = 'P0002'; end if;
  if v_refund.amount_kobo <> p_amount_kobo or v_refund.currency <> p_currency then
    raise exception 'Refund amount or currency mismatch';
  end if;
  if p_refund_reference is not null and p_refund_reference <> '' then
    update public.refunds set provider_refund_reference = p_refund_reference
      where id = v_refund.id;
  end if;

  update public.refunds set status = v_status, updated_at = now(),
    processed_at = case when v_status = 'processed' then now() else processed_at end
    where id = v_refund.id;
  if v_status = 'processed' then
    update public.payments set status = 'refunded' where id = v_payment.id;
    update public.orders set status = 'refunded', updated_at = now() where id = v_payment.order_id;
  elsif v_status = 'failed' then
    update public.payments set status = 'successful' where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now() where id = v_payment.order_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_paystack_refund_status(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.update_paystack_refund_status(text,text,text,bigint,text) to service_role;

create policy "Refund records are server-only" on public.refunds
for all to anon, authenticated using (false) with check (false);


create index if not exists refunds_initiated_by_idx on public.refunds(initiated_by);

create or replace function public.update_paystack_refund_status(
  p_transaction_reference text,
  p_refund_reference text,
  p_status text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted payment service required' using errcode = '42501';
  end if;
  v_status := case p_status
    when 'pending' then 'pending'
    when 'processing' then 'processing'
    when 'needs-attention' then 'needs_attention'
    when 'processed' then 'processed'
    when 'failed' then 'failed'
    else null
  end;
  if v_status is null then raise exception 'Unsupported refund status'; end if;

  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_transaction_reference
    for update;
  if not found then raise exception 'Original payment not found' using errcode = 'P0002'; end if;

  select * into v_refund from public.refunds
    where payment_id = v_payment.id
    for update;
  if not found then raise exception 'Refund request not found' using errcode = 'P0002'; end if;
  if p_refund_reference is not null and p_refund_reference <> ''
    and p_refund_reference <> v_refund.provider_refund_reference then
    raise exception 'Refund reference mismatch';
  end if;
  if v_refund.amount_kobo <> p_amount_kobo or v_refund.currency <> p_currency then
    raise exception 'Refund amount or currency mismatch';
  end if;

  -- Ignore stale/out-of-order notifications; never move a completed refund backwards.
  if v_refund.status = 'processed' then return true; end if;
  if v_refund.status = 'failed' and v_status <> 'processed' then return true; end if;
  if v_refund.status in ('processing','needs_attention') and v_status = 'pending' then return true; end if;

  update public.refunds set status = v_status, updated_at = now(),
    processed_at = case when v_status = 'processed' then now() else processed_at end
    where id = v_refund.id;
  if v_status = 'processed' then
    update public.payments set status = 'refunded' where id = v_payment.id;
    update public.orders set status = 'refunded', updated_at = now() where id = v_payment.order_id;
  elsif v_status = 'failed' then
    update public.payments set status = 'successful' where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now() where id = v_payment.order_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_paystack_refund_status(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.update_paystack_refund_status(text,text,text,bigint,text) to service_role;


create or replace function public.update_paystack_refund_status(
  p_transaction_reference text,
  p_refund_reference text,
  p_status text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted payment service required' using errcode = '42501';
  end if;
  v_status := case p_status
    when 'pending' then 'pending'
    when 'processing' then 'processing'
    when 'needs-attention' then 'needs_attention'
    when 'processed' then 'processed'
    when 'failed' then 'failed'
    else null
  end;
  if v_status is null then raise exception 'Unsupported refund status'; end if;

  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_transaction_reference
    for update;
  if not found then raise exception 'Original payment not found' using errcode = 'P0002'; end if;

  select * into v_refund from public.refunds
    where payment_id = v_payment.id
    for update;
  if not found then raise exception 'Refund request not found' using errcode = 'P0002'; end if;
  if p_refund_reference is not null and p_refund_reference <> ''
    and p_refund_reference <> v_refund.provider_refund_reference then
    return true; -- stale event for a previous refund attempt
  end if;
  if v_refund.amount_kobo <> p_amount_kobo or v_refund.currency <> p_currency then
    raise exception 'Refund amount or currency mismatch';
  end if;

  -- Ignore stale/out-of-order notifications; never move a completed refund backwards.
  if v_refund.status = 'processed' then return true; end if;
  if v_refund.status = 'failed' and v_status <> 'processed' then return true; end if;
  if v_refund.status in ('processing','needs_attention') and v_status = 'pending' then return true; end if;

  update public.refunds set status = v_status, updated_at = now(),
    processed_at = case when v_status = 'processed' then now() else processed_at end
    where id = v_refund.id;
  if v_status = 'processed' then
    update public.payments set status = 'refunded' where id = v_payment.id;
    update public.orders set status = 'refunded', updated_at = now() where id = v_payment.order_id;
  elsif v_status = 'failed' then
    update public.payments set status = 'successful' where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now() where id = v_payment.order_id;
  end if;
  return true;
end;
$$;

revoke all on function public.update_paystack_refund_status(text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.update_paystack_refund_status(text,text,text,bigint,text) to service_role;


create unique index if not exists fulfilments_order_vendor_unique
  on public.fulfilments(order_id, vendor_id);

create or replace function public.finalize_paystack_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_item record;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted payment service required' using errcode = '42501';
  end if;
  select * into v_payment from public.payments
    where provider = 'paystack' and provider_reference = p_reference
    for update;
  if not found then raise exception 'Payment reference not found' using errcode = 'P0002'; end if;
  if v_payment.status = 'successful' then return true; end if;
  if v_payment.status not in ('pending','initialized') then
    raise exception 'Payment is not eligible for successful reconciliation';
  end if;
  if v_payment.amount_kobo <> p_amount_kobo or v_payment.currency <> p_currency then
    raise exception 'Payment amount or currency mismatch';
  end if;

  perform 1 from public.orders
    where id = v_payment.order_id and status = 'awaiting_payment'
    for update;
  if not found then raise exception 'Order is not awaiting payment'; end if;

  begin
    for v_item in
      select product_id, quantity from public.order_items
      where order_id = v_payment.order_id and product_id is not null
    loop
      update public.products
        set stock_quantity = stock_quantity - v_item.quantity::integer,
            updated_at = now()
        where id = v_item.product_id
          and stock_quantity >= v_item.quantity
          and status = 'active';
      if not found then
        raise exception 'Stock unavailable at payment confirmation' using errcode = 'P0001';
      end if;
    end loop;
  exception when sqlstate 'P0001' then
    update public.payments set status = 'successful', verified_at = now()
      where id = v_payment.id;
    update public.orders set status = 'disputed', updated_at = now()
      where id = v_payment.order_id;
    return true;
  end;

  update public.payments set status = 'successful', verified_at = now()
    where id = v_payment.id;
  update public.orders set status = 'paid', updated_at = now()
    where id = v_payment.order_id;

  -- Create one seller-managed fulfilment per vendor on a paid multi-vendor order.
  insert into public.fulfilments(order_id, vendor_id, delivery_mode, status)
    select v_payment.order_id, oi.vendor_id, 'seller', 'pending'
    from public.order_items oi
    where oi.order_id = v_payment.order_id
    group by oi.vendor_id
    on conflict (order_id, vendor_id) do nothing;

  return true;
end;
$$;

revoke all on function public.finalize_paystack_payment(text,bigint,text) from public, anon, authenticated;
grant execute on function public.finalize_paystack_payment(text,bigint,text) to service_role;

-- Rider delivery assignment foundation.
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
  on public.rider_profiles for all to anon, authenticated using (false) with check (false);
create policy "Delivery assignments are server-managed"
  on public.delivery_assignments for all to anon, authenticated using (false) with check (false);

create policy part_fitment_requests_deny_client_access
  on public.part_fitment_requests for all to anon, authenticated
  using (false) with check (false);

create index if not exists delivery_assignments_assigned_by_idx
  on public.delivery_assignments(assigned_by);

-- Atomic rider, fulfilment and order delivery updates.
create or replace function public.update_rider_delivery(
  p_assignment_id uuid,
  p_rider_id uuid,
  p_expected_status text,
  p_next_status text,
  p_rider_note text,
  p_proof_path text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_assignment public.delivery_assignments%rowtype;
  v_fulfilment public.fulfilments%rowtype;
  v_now timestamptz := now();
  v_fulfilment_status text;
  v_order_status text;
  v_statuses text[];
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Trusted delivery service required' using errcode = '42501'; end if;
  select * into v_assignment from public.delivery_assignments where id=p_assignment_id and rider_id=p_rider_id for update;
  if not found then raise exception 'Assigned delivery not found' using errcode = 'P0002'; end if;
  if v_assignment.status<>p_expected_status then raise exception 'Delivery status changed; refresh and retry' using errcode = '40001'; end if;
  if not ((v_assignment.status='assigned' and p_next_status='picked_up') or (v_assignment.status='picked_up' and p_next_status='in_transit') or (v_assignment.status='in_transit' and p_next_status in ('delivered','failed','returned')) or (v_assignment.status='failed' and p_next_status in ('in_transit','returned'))) then raise exception 'Delivery status transition is not allowed' using errcode = '22023'; end if;
  if p_next_status='delivered' and coalesce(p_proof_path,'')='' then raise exception 'Proof of delivery is required' using errcode = '22023'; end if;
  select * into v_fulfilment from public.fulfilments where id=v_assignment.fulfilment_id and delivery_mode='platform' for update;
  if not found then raise exception 'Platform fulfilment not found' using errcode = 'P0002'; end if;
  update public.delivery_assignments set status=p_next_status,rider_note=nullif(left(coalesce(p_rider_note,''),500),''),picked_up_at=case when p_next_status='picked_up' then v_now else picked_up_at end,dispatched_at=case when p_next_status='in_transit' then v_now else dispatched_at end,delivered_at=case when p_next_status='delivered' then v_now else delivered_at end,proof_of_delivery_path=case when p_next_status='delivered' then p_proof_path else proof_of_delivery_path end,updated_at=v_now where id=v_assignment.id returning * into v_assignment;
  v_fulfilment_status:=case when p_next_status='picked_up' then 'ready_for_pickup' else p_next_status end;
  update public.fulfilments set status=v_fulfilment_status,dispatched_at=case when p_next_status='in_transit' then v_now else dispatched_at end,delivered_at=case when p_next_status='delivered' then v_now else delivered_at end,proof_of_delivery_path=case when p_next_status='delivered' then p_proof_path else proof_of_delivery_path end where id=v_fulfilment.id;
  select array_agg(status) into v_statuses from public.fulfilments where order_id=v_fulfilment.order_id;
  if cardinality(v_statuses)>0 and v_statuses <@ array['delivered']::text[] then v_order_status:='delivered';
  elsif cardinality(v_statuses)>0 and v_statuses <@ array['in_transit','delivered']::text[] then v_order_status:='shipped';
  elsif v_statuses && array['in_transit','delivered']::text[] then v_order_status:='partially_fulfilled'; end if;
  if v_order_status is not null then update public.orders set status=v_order_status,updated_at=v_now where id=v_fulfilment.order_id and status in ('paid','processing','partially_fulfilled','shipped'); end if;
  return jsonb_build_object('id',v_assignment.id,'status',v_assignment.status,'picked_up_at',v_assignment.picked_up_at,'dispatched_at',v_assignment.dispatched_at,'delivered_at',v_assignment.delivered_at);
end;
$$;
revoke all on function public.update_rider_delivery(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.update_rider_delivery(uuid,uuid,text,text,text,text) to service_role;

-- Atomic platform delivery assignment.
create or replace function public.assign_platform_delivery(
  p_fulfilment_id uuid,
  p_rider_id uuid,
  p_assigned_by uuid
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_rider public.rider_profiles%rowtype;
  v_fulfilment public.fulfilments%rowtype;
  v_assignment public.delivery_assignments%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Trusted delivery service required' using errcode='42501'; end if;
  select * into v_rider from public.rider_profiles where id=p_rider_id and verification_status='verified' for share;
  if not found then raise exception 'Only verified riders can receive assignments' using errcode='P0002'; end if;
  select * into v_fulfilment from public.fulfilments where id=p_fulfilment_id for update;
  if not found then raise exception 'Fulfilment not found' using errcode='P0002'; end if;
  if v_fulfilment.status not in ('pending','ready_for_pickup','failed','returned') then raise exception 'Fulfilment is not available for assignment' using errcode='40001'; end if;
  insert into public.delivery_assignments(fulfilment_id,rider_id,assigned_by,status,assigned_at,picked_up_at,dispatched_at,delivered_at,proof_of_delivery_path,rider_note,updated_at)
  values(v_fulfilment.id,v_rider.id,p_assigned_by,'assigned',v_now,null,null,null,null,null,v_now)
  on conflict (fulfilment_id) do update set rider_id=excluded.rider_id,assigned_by=excluded.assigned_by,status='assigned',assigned_at=v_now,picked_up_at=null,dispatched_at=null,delivered_at=null,proof_of_delivery_path=null,rider_note=null,updated_at=v_now
  where public.delivery_assignments.status in ('failed','returned') returning * into v_assignment;
  if not found then raise exception 'Delivery already has an active or completed assignment' using errcode='40001'; end if;
  update public.fulfilments set delivery_mode='platform',status='pending',dispatched_at=null,delivered_at=null,proof_of_delivery_path=null where id=v_fulfilment.id;
  return jsonb_build_object('id',v_assignment.id,'fulfilment_id',v_assignment.fulfilment_id,'rider_id',v_assignment.rider_id,'status',v_assignment.status,'assigned_at',v_assignment.assigned_at);
end;
$$;
revoke all on function public.assign_platform_delivery(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.assign_platform_delivery(uuid,uuid,uuid) to service_role;

-- Atomic, per-customer rate-limited spare-parts enquiry submission.
create or replace function public.create_part_fitment_request(
  p_customer_id uuid,p_product_id uuid,p_vehicle_type text,p_make text,p_model text,
  p_model_year integer,p_engine_or_variant text,p_part_number text,p_message text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_vendor_id uuid; v_request public.part_fitment_requests%rowtype; v_count integer;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Trusted marketplace service required' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_customer_id::text, 0));
  select count(*) into v_count from public.part_fitment_requests
    where customer_id=p_customer_id and created_at >= now() - interval '1 hour';
  if v_count >= 5 then raise exception 'Fitment enquiry rate limit reached' using errcode='P0001'; end if;
  select p.vendor_id into v_vendor_id from public.products p
    join public.vendor_profiles v on v.id=p.vendor_id
    where p.id=p_product_id and p.department_slug='spare-parts'
      and p.status='active' and v.verification_status='verified';
  if v_vendor_id is null then raise exception 'Spare-parts listing is not available for enquiries' using errcode='P0002'; end if;
  insert into public.part_fitment_requests(customer_id,product_id,vendor_id,vehicle_type,make,model,model_year,engine_or_variant,part_number,message)
  values(p_customer_id,p_product_id,v_vendor_id,p_vehicle_type,left(trim(p_make),100),left(trim(p_model),120),p_model_year,
    nullif(left(trim(coalesce(p_engine_or_variant,'')),120),''),nullif(left(trim(coalesce(p_part_number,'')),120),''),
    nullif(left(trim(coalesce(p_message,'')),1500),'')) returning * into v_request;
  return jsonb_build_object('id',v_request.id,'status',v_request.status,'created_at',v_request.created_at);
end;
$$;
revoke all on function public.create_part_fitment_request(uuid,uuid,text,text,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.create_part_fitment_request(uuid,uuid,text,text,text,integer,text,text,text) to service_role;
