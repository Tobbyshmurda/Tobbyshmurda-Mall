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
