alter table public.siggil_store_settings
  add column if not exists storefront_featured_product_id uuid references public.siggil_products(id) on delete set null;
alter table public.siggil_store_settings drop constraint if exists siggil_store_settings_storefront_layout_check;
alter table public.siggil_store_settings add constraint siggil_store_settings_storefront_layout_check
  check (storefront_layout in ('editorial','gallery','drop','lookbook','archive','runway','collection','campaign','essentials','carousel','split','minimal'));
