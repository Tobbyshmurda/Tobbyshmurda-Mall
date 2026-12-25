create policy "Refund records are server-only" on public.refunds
for all to anon, authenticated using (false) with check (false);
