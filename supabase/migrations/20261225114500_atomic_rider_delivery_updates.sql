-- Atomically reconcile rider, fulfilment and order delivery states.
create or replace function public.update_rider_delivery(
  p_assignment_id uuid,
  p_rider_id uuid,
  p_expected_status text,
  p_next_status text,
  p_rider_note text,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignment public.delivery_assignments%rowtype;
  v_fulfilment public.fulfilments%rowtype;
  v_now timestamptz := now();
  v_fulfilment_status text;
  v_order_status text;
  v_statuses text[];
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted delivery service required' using errcode = '42501';
  end if;
  select * into v_assignment from public.delivery_assignments
    where id = p_assignment_id and rider_id = p_rider_id
    for update;
  if not found then raise exception 'Assigned delivery not found' using errcode = 'P0002'; end if;
  if v_assignment.status <> p_expected_status then
    raise exception 'Delivery status changed; refresh and retry' using errcode = '40001';
  end if;
  if not (
    (v_assignment.status = 'assigned' and p_next_status = 'picked_up') or
    (v_assignment.status = 'picked_up' and p_next_status = 'in_transit') or
    (v_assignment.status = 'in_transit' and p_next_status in ('delivered','failed','returned')) or
    (v_assignment.status = 'failed' and p_next_status in ('in_transit','returned'))
  ) then
    raise exception 'Delivery status transition is not allowed' using errcode = '22023';
  end if;
  if p_next_status = 'delivered' and coalesce(p_proof_path,'') = '' then
    raise exception 'Proof of delivery is required' using errcode = '22023';
  end if;
  select * into v_fulfilment from public.fulfilments
    where id = v_assignment.fulfilment_id and delivery_mode = 'platform'
    for update;
  if not found then raise exception 'Platform fulfilment not found' using errcode = 'P0002'; end if;

  update public.delivery_assignments set
    status = p_next_status,
    rider_note = nullif(left(coalesce(p_rider_note,''),500),''),
    picked_up_at = case when p_next_status = 'picked_up' then v_now else picked_up_at end,
    dispatched_at = case when p_next_status = 'in_transit' then v_now else dispatched_at end,
    delivered_at = case when p_next_status = 'delivered' then v_now else delivered_at end,
    proof_of_delivery_path = case when p_next_status = 'delivered' then p_proof_path else proof_of_delivery_path end,
    updated_at = v_now
    where id = v_assignment.id returning * into v_assignment;

  v_fulfilment_status := case
    when p_next_status = 'picked_up' then 'ready_for_pickup'
    else p_next_status
  end;
  update public.fulfilments set
    status = v_fulfilment_status,
    dispatched_at = case when p_next_status = 'in_transit' then v_now else dispatched_at end,
    delivered_at = case when p_next_status = 'delivered' then v_now else delivered_at end,
    proof_of_delivery_path = case when p_next_status = 'delivered' then p_proof_path else proof_of_delivery_path end
    where id = v_fulfilment.id;

  select array_agg(status) into v_statuses from public.fulfilments where order_id = v_fulfilment.order_id;
  if cardinality(v_statuses) > 0 and v_statuses <@ array['delivered']::text[] then
    v_order_status := 'delivered';
  elsif cardinality(v_statuses) > 0 and v_status <@ array['in_transit','delivered']::text[] then
    v_order_status := 'shipped';
  elsif v_statuses && array['in_transit','delivered']::text[] then
    v_order_status := 'partially_fulfilled';
  end if;
  if v_order_status is not null then
    update public.orders set status = v_order_status, updated_at = v_now
      where id = v_fulfilment.order_id
        and status in ('paid','processing','partially_fulfilled','shipped');
  end if;
  return jsonb_build_object(
    'id',v_assignment.id,'status',v_assignment.status,
    'picked_up_at',v_assignment.picked_up_at,
    'dispatched_at',v_assignment.dispatched_at,
    'delivered_at',v_assignment.delivered_at
  );
end;
$$;

revoke all on function public.update_rider_delivery(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.update_rider_delivery(uuid,uuid,text,text,text,text) to service_role;
