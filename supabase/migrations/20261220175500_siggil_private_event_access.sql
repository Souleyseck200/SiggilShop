revoke select, update, delete on public.siggil_daily_product_views from anon;
create index if not exists siggil_product_view_counts_day_idx
  on public.siggil_product_view_counts(local_day desc, product_id);
