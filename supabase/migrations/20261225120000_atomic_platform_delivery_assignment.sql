-- Serialize platform delivery assignment and prevent concurrent rider reassignment.
create or replace function public.assign_platform_delivery(
  p_fulfilment_id uuid,
  p_rider_id uuid,
  p_assigned_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rider public.rider_profiles%rowtype;
  v_fulfilment public.fulfilments%rowtype;
  v_assignment public.delivery_assignments%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Trusted delivery service required' using errcode='42501';
  end if;
  select * into v_rider from public.rider_profiles
    where id=p_rider_id and verification_status='verified'
    for share;
  if not found then raise exception 'Only verified riders can receive assignments' using errcode='P0002'; end if;
  select * into v_fulfilment from public.fulfilments
    where id=p_fulfilment_id
    for update;
  if not found then raise exception 'Fulfilment not found' using errcode='P0002'; end if;
  if v_fulfilment.status not in ('pending','ready_for_pickup','failed','returned') then
    raise exception 'Fulfilment is not available for assignment' using errcode='40001';
  end if;
  insert into public.delivery_assignments(
    fulfilment_id,rider_id,assigned_by,status,assigned_at,picked_up_at,
    dispatched_at,delivered_at,proof_of_delivery_path,rider_note,updated_at
  ) values (
    v_fulfilment.id,v_rider.id,p_assigned_by,'assigned',v_now,null,
    null,null,null,null,v_now
  )
  on conflict (fulfilment_id) do update set
    rider_id=excluded.rider_id,assigned_by=excluded.assigned_by,status='assigned',
    assigned_at=v_now,picked_up_at=null,dispatched_at=null,delivered_at=null,
    proof_of_delivery_path=null,rider_note=null,updated_at=v_now
  where public.delivery_assignments.status in ('failed','returned')
  returning * into v_assignment;
  if not found then
    raise exception 'Delivery already has an active or completed assignment' using errcode='40001';
  end if;
  update public.fulfilments set delivery_mode='platform',status='pending',
    dispatched_at=null,delivered_at=null,proof_of_delivery_path=null
    where id=v_fulfilment.id;
  return jsonb_build_object(
    'id',v_assignment.id,'fulfilment_id',v_assignment.fulfilment_id,
    'rider_id',v_assignment.rider_id,'status',v_assignment.status,
    'assigned_at',v_assignment.assigned_at
  );
end;
$$;
revoke all on function public.assign_platform_delivery(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.assign_platform_delivery(uuid,uuid,uuid) to service_role;
