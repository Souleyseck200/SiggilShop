revoke all on function public.siggil_public_create_checkout_order(jsonb,text,text,text,jsonb,text,boolean,text)
  from public, anon, authenticated;
grant execute on function public.siggil_public_create_checkout_order(jsonb,text,text,text,jsonb,text,boolean,text)
  to service_role;

drop policy if exists siggil_product_view_counts_public_read on public.siggil_product_view_counts;
create policy siggil_product_view_counts_public_read on public.siggil_product_view_counts
for select to anon
using (
  local_day >= (now() at time zone 'Europe/Madrid')::date - 6
  and exists (
    select 1 from public.siggil_products p
    where p.id = siggil_product_view_counts.product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now()
  )
  and exists (
    select 1 from public.siggil_public_variants pv
    where pv.product_id = siggil_product_view_counts.product_id and pv.is_active
      and (pv.available_units > 0 or (pv.made_to_order_enabled and pv.production_available > 0))
  )
);
