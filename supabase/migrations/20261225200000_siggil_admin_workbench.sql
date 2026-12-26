alter table public.siggil_categories
  add column if not exists description_es text not null default '',
  add column if not exists description_fr text not null default '',
  add column if not exists image_path text,
  add column if not exists image_alt_es text not null default '',
  add column if not exists image_alt_fr text not null default '',
  add column if not exists seo_title_es text not null default '',
  add column if not exists seo_title_fr text not null default '',
  add column if not exists seo_description_es text not null default '',
  add column if not exists seo_description_fr text not null default '';

alter table public.siggil_hero_slides
  add column if not exists focus_x integer not null default 50 check (focus_x between 0 and 100),
  add column if not exists focus_y integer not null default 50 check (focus_y between 0 and 100),
  add column if not exists content_position text not null default 'left' check (content_position in ('left', 'center', 'right'));

alter table public.siggil_store_settings
  add column if not exists storefront_layout text not null default 'editorial'
    check (storefront_layout in ('editorial', 'gallery', 'drop')),
  add column if not exists hero_transition text not null default 'cinematic'
    check (hero_transition in ('cinematic', 'slide', 'crossfade', 'deck')),
  add column if not exists hero_autoplay_seconds smallint not null default 8
    check (hero_autoplay_seconds between 0 and 60);

create sequence if not exists public.siggil_order_reference_seq;
create or replace function siggil_private.next_order_reference()
returns text language sql volatile security definer set search_path = ''
as $$
  select 'SG-' || to_char(clock_timestamp(), 'YYYY') || '-' ||
    lpad(nextval('public.siggil_order_reference_seq'::regclass)::text, 6, '0');
$$;
revoke all on function siggil_private.next_order_reference() from public;
grant execute on function siggil_private.next_order_reference() to anon, authenticated, service_role;
alter table public.siggil_orders alter column reference set default siggil_private.next_order_reference();

create table if not exists public.siggil_collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name_es text not null check (length(trim(name_es)) between 1 and 120),
  name_fr text not null default '' check (length(name_fr) <= 120),
  description_es text not null default '',
  description_fr text not null default '',
  image_path text,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists siggil_collections_public_idx
  on public.siggil_collections(is_active, sort_order, starts_at, ends_at);

create table if not exists public.siggil_collection_products (
  collection_id uuid not null references public.siggil_collections(id) on delete cascade,
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (collection_id, product_id)
);
create index if not exists siggil_collection_products_order_idx
  on public.siggil_collection_products(collection_id, sort_order);

create table if not exists public.siggil_discounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(trim(code)) and length(code) between 3 and 40),
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  amount bigint not null check (amount > 0),
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  minimum_order_cents bigint not null default 0 check (minimum_order_cents >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  redemption_count integer not null default 0 check (redemption_count >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (discount_type <> 'percentage' or amount <= 100)
);
create index if not exists siggil_discounts_active_idx
  on public.siggil_discounts(is_active, starts_at, ends_at);

alter table public.siggil_collections enable row level security;
alter table public.siggil_collection_products enable row level security;
alter table public.siggil_discounts enable row level security;

drop policy if exists siggil_collections_public_read on public.siggil_collections;
create policy siggil_collections_public_read on public.siggil_collections
for select to anon using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists siggil_collections_admin_read on public.siggil_collections;
create policy siggil_collections_admin_read on public.siggil_collections
for select to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collections_admin_insert on public.siggil_collections;
create policy siggil_collections_admin_insert on public.siggil_collections
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collections_admin_update on public.siggil_collections;
create policy siggil_collections_admin_update on public.siggil_collections
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collections_admin_delete on public.siggil_collections;
create policy siggil_collections_admin_delete on public.siggil_collections
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy if exists siggil_collection_products_public_read on public.siggil_collection_products;
create policy siggil_collection_products_public_read on public.siggil_collection_products
for select to anon using (exists (
  select 1 from public.siggil_collections c
  where c.id = collection_id and c.is_active
    and (c.starts_at is null or c.starts_at <= now())
    and (c.ends_at is null or c.ends_at > now())
));
drop policy if exists siggil_collection_products_admin_read on public.siggil_collection_products;
create policy siggil_collection_products_admin_read on public.siggil_collection_products
for select to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collection_products_admin_insert on public.siggil_collection_products;
create policy siggil_collection_products_admin_insert on public.siggil_collection_products
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collection_products_admin_update on public.siggil_collection_products;
create policy siggil_collection_products_admin_update on public.siggil_collection_products
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_collection_products_admin_delete on public.siggil_collection_products;
create policy siggil_collection_products_admin_delete on public.siggil_collection_products
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

drop policy if exists siggil_discounts_admin_read on public.siggil_discounts;
create policy siggil_discounts_admin_read on public.siggil_discounts
for select to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_discounts_admin_insert on public.siggil_discounts;
create policy siggil_discounts_admin_insert on public.siggil_discounts
for insert to authenticated with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_discounts_admin_update on public.siggil_discounts;
create policy siggil_discounts_admin_update on public.siggil_discounts
for update to authenticated using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_discounts_admin_delete on public.siggil_discounts;
create policy siggil_discounts_admin_delete on public.siggil_discounts
for delete to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

grant select on public.siggil_collections, public.siggil_collection_products to anon, authenticated;
grant insert, update, delete on public.siggil_collections, public.siggil_collection_products, public.siggil_discounts to authenticated;
grant select on public.siggil_discounts to authenticated;

create or replace function public.siggil_admin_adjust_inventory(
  p_variant_id uuid,
  p_delta integer,
  p_reason text,
  p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  movement_id uuid;
  updated_variant public.siggil_product_variants%rowtype;
begin
  if not siggil_private.has_admin_role(array['owner','operations']) then
    raise exception 'admin_role_required' using errcode = '42501';
  end if;
  if p_delta = 0 or length(trim(coalesce(p_reason, ''))) < 3 or length(p_reason) > 500 then
    raise exception 'invalid_inventory_adjustment' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 16 or length(p_idempotency_key) > 120 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;

  insert into public.siggil_inventory_movements(
    variant_id, actor_id, movement_type, physical_delta, reason, idempotency_key
  ) values (
    p_variant_id, auth.uid(), case when p_delta > 0 then 'receipt' else 'adjustment' end,
    p_delta, trim(p_reason), p_idempotency_key
  ) on conflict (idempotency_key) do nothing
  returning id into movement_id;

  if movement_id is null then
    return jsonb_build_object('replayed', true);
  end if;

  update public.siggil_product_variants
  set physical_units = physical_units + p_delta, updated_at = now()
  where id = p_variant_id
    and physical_units + p_delta >= quarantined_units + reserved_units + allocated_units
  returning * into updated_variant;

  if not found then
    raise exception 'inventory_below_committed_units_or_variant_missing' using errcode = '23514';
  end if;

  insert into public.siggil_audit_log(actor_id, entity, entity_id, action, reason, metadata)
  values (auth.uid(), 'product_variant', p_variant_id, 'inventory_adjusted', trim(p_reason),
    jsonb_build_object('delta', p_delta, 'physical_units', updated_variant.physical_units, 'movement_id', movement_id));

  return jsonb_build_object(
    'replayed', false,
    'movement_id', movement_id,
    'variant_id', updated_variant.id,
    'physical_units', updated_variant.physical_units,
    'quarantined_units', updated_variant.quarantined_units,
    'reserved_units', updated_variant.reserved_units,
    'allocated_units', updated_variant.allocated_units
  );
end;
$$;
revoke all on function public.siggil_admin_adjust_inventory(uuid, integer, text, text) from public, anon;
grant execute on function public.siggil_admin_adjust_inventory(uuid, integer, text, text) to authenticated;

