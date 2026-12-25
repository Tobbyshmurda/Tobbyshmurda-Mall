-- Prevent multiple payable Paystack attempts for one order.
-- A retry must resume the existing checkout instead of creating a second charge path.
create unique index if not exists payments_one_active_attempt_per_order
  on public.payments(order_id)
  where status in ('initialized', 'pending');
