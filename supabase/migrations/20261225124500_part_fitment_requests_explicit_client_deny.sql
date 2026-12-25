-- Explicitly deny all browser roles; all enquiries are mediated by authenticated server routes.
create policy part_fitment_requests_deny_client_access
  on public.part_fitment_requests
  for all
  to anon, authenticated
  using (false)
  with check (false);

create index if not exists delivery_assignments_assigned_by_idx
  on public.delivery_assignments(assigned_by);
