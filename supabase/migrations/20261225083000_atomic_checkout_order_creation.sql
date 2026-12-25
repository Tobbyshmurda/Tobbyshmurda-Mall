-- Atomic, authenticated checkout order creation.
-- Payment initialization and stock deduction happen only in trusted payment flows.
alter table public.orders
  add column if not exists idempotency_key text,
  add constraint orders_idempotency_key_unique unique (customer_id, idempotency_key);

create or replace function public.create_checkout_order(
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
  v_customer uuid := auth.uid();
  v_order_id uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity numeric(12,3);
  v_unit_price bigint;
  v_subtotal bigint := 0;
  v_delivery_fee bigint := 0;
  v_order_number text;
begin
  if v_customer is null then
    raise exception 'Authentication required' using errcode = '28000';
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
  if v_order_id is not null then
    return v_order_id;
  end if;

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
    elsif v_product.sale_mode = 'wholesale' then
      v_unit_price := v_product.price_kobo;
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

revoke all on function public.create_checkout_order(jsonb,jsonb,text) from public, anon;
grant execute on function public.create_checkout_order(jsonb,jsonb,text) to authenticated;
