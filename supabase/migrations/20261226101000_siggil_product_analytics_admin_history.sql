drop policy if exists siggil_product_view_counts_admin_read on public.siggil_product_view_counts;
create policy siggil_product_view_counts_admin_read on public.siggil_product_view_counts
for select to authenticated
using (siggil_private.has_admin_role(array['owner','catalog','finance']));
