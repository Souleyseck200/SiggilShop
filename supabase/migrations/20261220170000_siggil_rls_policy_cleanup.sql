-- Keep public reads and authenticated administration in distinct policies.
drop policy siggil_membership_self_read on public.siggil_admin_memberships;
drop policy siggil_membership_owner_manage on public.siggil_admin_memberships;
create policy siggil_membership_read on public.siggil_admin_memberships
for select to authenticated
using (user_id = (select auth.uid()) or siggil_private.has_admin_role(array['owner']));
create policy siggil_membership_owner_insert on public.siggil_admin_memberships
for insert to authenticated with check (siggil_private.has_admin_role(array['owner']));
create policy siggil_membership_owner_update on public.siggil_admin_memberships
for update to authenticated using (siggil_private.has_admin_role(array['owner']))
with check (siggil_private.has_admin_role(array['owner']));
create policy siggil_membership_owner_delete on public.siggil_admin_memberships
for delete to authenticated using (siggil_private.has_admin_role(array['owner']));

drop policy siggil_categories_public_read on public.siggil_categories;
drop policy siggil_categories_admin_manage on public.siggil_categories;
create policy siggil_categories_anon_read on public.siggil_categories
for select to anon using (is_active);
create policy siggil_categories_authenticated_read on public.siggil_categories
for select to authenticated using (is_active or siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_categories_admin_insert on public.siggil_categories
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_categories_admin_update on public.siggil_categories
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_categories_admin_delete on public.siggil_categories
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy siggil_products_public_read on public.siggil_products;
drop policy siggil_products_admin_manage on public.siggil_products;
create policy siggil_products_anon_read on public.siggil_products
for select to anon using (status = 'published' and published_at is not null and published_at <= now());
create policy siggil_products_authenticated_read on public.siggil_products
for select to authenticated using (
  (status = 'published' and published_at is not null and published_at <= now())
  or siggil_private.has_admin_role(array['owner','catalog'])
);
create policy siggil_products_admin_insert on public.siggil_products
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_products_admin_update on public.siggil_products
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_products_admin_delete on public.siggil_products
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy siggil_variants_public_read on public.siggil_product_variants;

drop policy siggil_media_public_read on public.siggil_product_media;
drop policy siggil_media_admin_manage on public.siggil_product_media;
create policy siggil_media_anon_read on public.siggil_product_media
for select to anon using (exists (
  select 1 from public.siggil_products p where p.id = product_id
    and p.status = 'published' and p.published_at is not null and p.published_at <= now()
));
create policy siggil_media_authenticated_read on public.siggil_product_media
for select to authenticated using (
  exists (select 1 from public.siggil_products p where p.id = product_id
    and p.status = 'published' and p.published_at is not null and p.published_at <= now())
  or siggil_private.has_admin_role(array['owner','catalog'])
);
create policy siggil_media_admin_insert on public.siggil_product_media
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_media_admin_update on public.siggil_product_media
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_media_admin_delete on public.siggil_product_media
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy siggil_hero_public_read on public.siggil_hero_slides;
drop policy siggil_hero_admin_manage on public.siggil_hero_slides;
create policy siggil_hero_anon_read on public.siggil_hero_slides
for select to anon using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy siggil_hero_authenticated_read on public.siggil_hero_slides
for select to authenticated using (
  (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
  or siggil_private.has_admin_role(array['owner','catalog'])
);
create policy siggil_hero_admin_insert on public.siggil_hero_slides
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_hero_admin_update on public.siggil_hero_slides
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
create policy siggil_hero_admin_delete on public.siggil_hero_slides
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy siggil_settings_public_read on public.siggil_store_settings;
drop policy siggil_settings_admin_manage on public.siggil_store_settings;
create policy siggil_settings_anon_read on public.siggil_store_settings
for select to anon using (singleton);
create policy siggil_settings_authenticated_read on public.siggil_store_settings
for select to authenticated using (singleton or siggil_private.has_admin_role(array['owner','catalog','operations']));
create policy siggil_settings_admin_insert on public.siggil_store_settings
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog','operations']));
create policy siggil_settings_admin_update on public.siggil_store_settings
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog','operations']))
with check (siggil_private.has_admin_role(array['owner','catalog','operations']));
create policy siggil_settings_admin_delete on public.siggil_store_settings
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog','operations']));

drop policy siggil_shipping_zones_public_read on public.siggil_shipping_zones;
drop policy siggil_shipping_zones_admin_manage on public.siggil_shipping_zones;
create policy siggil_shipping_zones_anon_read on public.siggil_shipping_zones
for select to anon using (is_active);
create policy siggil_shipping_zones_authenticated_read on public.siggil_shipping_zones
for select to authenticated using (is_active or siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_zones_admin_insert on public.siggil_shipping_zones
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_zones_admin_update on public.siggil_shipping_zones
for update to authenticated using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_zones_admin_delete on public.siggil_shipping_zones
for delete to authenticated using (siggil_private.has_admin_role(array['owner','operations']));

drop policy siggil_shipping_postcodes_public_read on public.siggil_shipping_postcodes;
drop policy siggil_shipping_postcodes_admin_manage on public.siggil_shipping_postcodes;
create policy siggil_shipping_postcodes_anon_read on public.siggil_shipping_postcodes
for select to anon using (exists (
  select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active
));
create policy siggil_shipping_postcodes_authenticated_read on public.siggil_shipping_postcodes
for select to authenticated using (
  exists (select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active)
  or siggil_private.has_admin_role(array['owner','operations'])
);
create policy siggil_shipping_postcodes_admin_insert on public.siggil_shipping_postcodes
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_postcodes_admin_update on public.siggil_shipping_postcodes
for update to authenticated using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_postcodes_admin_delete on public.siggil_shipping_postcodes
for delete to authenticated using (siggil_private.has_admin_role(array['owner','operations']));

drop policy siggil_shipping_rates_public_read on public.siggil_shipping_rates;
drop policy siggil_shipping_rates_admin_manage on public.siggil_shipping_rates;
create policy siggil_shipping_rates_anon_read on public.siggil_shipping_rates
for select to anon using (is_active and valid_from <= now() and (valid_until is null or valid_until > now())
  and exists (select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active));
create policy siggil_shipping_rates_authenticated_read on public.siggil_shipping_rates
for select to authenticated using (
  (is_active and valid_from <= now() and (valid_until is null or valid_until > now())
    and exists (select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active))
  or siggil_private.has_admin_role(array['owner','operations'])
);
create policy siggil_shipping_rates_admin_insert on public.siggil_shipping_rates
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_rates_admin_update on public.siggil_shipping_rates
for update to authenticated using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_rates_admin_delete on public.siggil_shipping_rates
for delete to authenticated using (siggil_private.has_admin_role(array['owner','operations']));
