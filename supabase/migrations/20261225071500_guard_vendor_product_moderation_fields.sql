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
