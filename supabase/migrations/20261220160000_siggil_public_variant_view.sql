-- Expose only customer-safe stock availability through a read-only view.
revoke select on public.siggil_product_variants from anon, authenticated;

create or replace view public.siggil_public_variants as
select
  v.id,
  v.product_id,
  v.sku,
  v.color_es,
  v.color_fr,
  v.color_hex,
  v.size_code,
  greatest(v.physical_units - v.quarantined_units - v.reserved_units - v.allocated_units, 0) as available_units,
  v.low_stock_threshold,
  v.made_to_order_enabled,
  v.production_days,
  greatest(v.production_quota - v.production_reserved, 0) as production_available,
  v.is_active,
  v.sort_order
from public.siggil_product_variants v
join public.siggil_products p on p.id = v.product_id
where v.is_active
  and p.status = 'published'
  and p.published_at is not null
  and p.published_at <= now();

grant select on public.siggil_public_variants to anon, authenticated;
