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
