-- Serialize per-customer submissions and enforce the hourly cap atomically.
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
