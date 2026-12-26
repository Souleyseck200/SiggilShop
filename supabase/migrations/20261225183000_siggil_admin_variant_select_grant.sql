-- Restore the table-level SELECT privilege required by authenticated admins.
-- RLS continues to restrict rows to owner, catalog, and operations roles.
grant select on public.siggil_product_variants to authenticated;
