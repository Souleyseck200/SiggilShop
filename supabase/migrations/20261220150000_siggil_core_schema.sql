-- SIGGIL commerce schema.
-- All public records are prefixed so the existing Maison schema remains untouched.
create schema if not exists siggil_private authorization postgres;
revoke all on schema siggil_private from public, anon;
grant usage on schema siggil_private to authenticated, service_role;

create table if not exists public.siggil_admin_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'catalog', 'operations', 'support', 'finance')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create or replace function siggil_private.has_admin_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (auth.jwt() ->> 'aal') = 'aal2'
      and exists (
        select 1
        from public.siggil_admin_memberships m
        where m.user_id = (select auth.uid())
          and m.is_active
          and m.role = any (allowed_roles)
      )),
    false
  );
$$;
revoke all on function siggil_private.has_admin_role(text[]) from public, anon;
grant execute on function siggil_private.has_admin_role(text[]) to authenticated, service_role;

create or replace function siggil_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
grant execute on function siggil_private.touch_updated_at() to authenticated, service_role;

create table if not exists public.siggil_categories (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (length(trim(name_es)) between 1 and 80),
  name_fr text not null default '' check (length(name_fr) <= 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.siggil_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.siggil_categories(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name_es text not null check (length(trim(name_es)) between 1 and 160),
  name_fr text not null default '' check (length(name_fr) <= 160),
  description_es text not null default '',
  description_fr text not null default '',
  price_cents bigint not null check (price_cents > 0),
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  seo jsonb not null default '{}'::jsonb check (jsonb_typeof(seo) = 'object'),
  size_guide jsonb not null default '{}'::jsonb check (jsonb_typeof(size_guide) = 'object'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists siggil_products_public_idx
  on public.siggil_products(status, category_id, published_at);

create table if not exists public.siggil_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  sku text not null unique check (length(trim(sku)) between 1 and 80),
  color_es text not null check (length(trim(color_es)) between 1 and 60),
  color_fr text not null default '',
  color_hex text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  size_code text not null check (length(trim(size_code)) between 1 and 24),
  physical_units integer not null default 0 check (physical_units >= 0),
  quarantined_units integer not null default 0 check (quarantined_units >= 0),
  reserved_units integer not null default 0 check (reserved_units >= 0),
  allocated_units integer not null default 0 check (allocated_units >= 0),
  low_stock_threshold integer not null default 2 check (low_stock_threshold >= 0),
  made_to_order_enabled boolean not null default false,
  production_days integer not null default 0 check (production_days between 0 and 90),
  production_quota integer not null default 0 check (production_quota >= 0),
  production_reserved integer not null default 0 check (production_reserved >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, color_es, size_code),
  check (quarantined_units + reserved_units + allocated_units <= physical_units),
  check (production_reserved <= production_quota)
);
create index if not exists siggil_variants_product_idx
  on public.siggil_product_variants(product_id, sort_order);
create index if not exists siggil_variants_availability_idx
  on public.siggil_product_variants(is_active, physical_units, made_to_order_enabled);

create table if not exists public.siggil_product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  variant_id uuid references public.siggil_product_variants(id) on delete set null,
  storage_path text not null unique,
  role text not null default 'detail'
    check (role in ('cover', 'front', 'back', 'detail', 'look', 'video')),
  alt_es text not null default '',
  alt_fr text not null default '',
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists siggil_product_media_order_idx
  on public.siggil_product_media(product_id, sort_order);

create table if not exists public.siggil_hero_slides (
  id uuid primary key default gen_random_uuid(),
  title_es text not null default '',
  title_fr text not null default '',
  subtitle_es text not null default '',
  subtitle_fr text not null default '',
  image_path text not null,
  cta_es text not null default 'Ver colección',
  cta_fr text not null default 'Voir la collection',
  product_id uuid references public.siggil_products(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists siggil_hero_active_idx
  on public.siggil_hero_slides(is_active, sort_order, starts_at, ends_at);

create table if not exists public.siggil_store_settings (
  singleton boolean primary key default true check (singleton),
  store_name text not null default 'SIGGIL',
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  locale_default text not null default 'es' check (locale_default in ('es', 'fr')),
  shipping_fee_cents bigint not null default 0 check (shipping_fee_cents >= 0),
  free_shipping_from_cents bigint check (free_shipping_from_cents is null or free_shipping_from_cents >= 0),
  checkout_enabled boolean not null default false,
  payment_provider text not null default 'disabled' check (payment_provider in ('disabled', 'stripe_checkout')),
  support_phone text not null default '',
  legal_content jsonb not null default '{}'::jsonb check (jsonb_typeof(legal_content) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.siggil_store_settings(singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.siggil_shipping_zones (
  id uuid primary key default gen_random_uuid(),
  name_es text not null,
  name_fr text not null default '',
  country_code char(2) not null default 'ES' check (country_code = 'ES'),
  priority integer not null default 0,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.siggil_shipping_postcodes (
  zone_id uuid not null references public.siggil_shipping_zones(id) on delete cascade,
  prefix text not null check (prefix ~ '^[0-9]{1,5}$'),
  is_excluded boolean not null default false,
  primary key (zone_id, prefix)
);

create table if not exists public.siggil_shipping_rates (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.siggil_shipping_zones(id) on delete restrict,
  carrier text not null default 'SIGGIL',
  service_name text not null,
  min_weight_g integer not null default 0 check (min_weight_g >= 0),
  max_weight_g integer check (max_weight_g is null or max_weight_g > min_weight_g),
  price_cents bigint not null check (price_cents >= 0),
  free_from_cents bigint check (free_from_cents is null or free_from_cents >= 0),
  delivery_min_days integer not null check (delivery_min_days >= 0),
  delivery_max_days integer not null check (delivery_max_days >= delivery_min_days),
  is_active boolean not null default false,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until > valid_from)
);
create index if not exists siggil_shipping_rates_lookup_idx
  on public.siggil_shipping_rates(zone_id, is_active, min_weight_g, max_weight_g);

create table if not exists public.siggil_orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('SG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  guest_access_hash bytea,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'paid', 'review', 'preparing', 'packed', 'in_transit', 'arrived', 'delivered', 'cancelled', 'returned')),
  buyer_name text not null,
  buyer_phone text not null,
  shipping_address jsonb not null check (jsonb_typeof(shipping_address) = 'object'),
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  shipping_cents bigint not null check (shipping_cents >= 0),
  total_cents bigint not null check (total_cents = subtotal_cents - discount_cents + shipping_cents),
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists siggil_orders_status_date_idx
  on public.siggil_orders(status, created_at desc);

create table if not exists public.siggil_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.siggil_orders(id) on delete restrict,
  variant_id uuid references public.siggil_product_variants(id) on delete set null,
  sku_snapshot text not null,
  product_name_es_snapshot text not null,
  product_name_fr_snapshot text not null default '',
  color_snapshot text not null,
  size_snapshot text not null,
  quantity integer not null check (quantity > 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  line_total_cents bigint not null check (line_total_cents >= 0),
  supply_mode text not null check (supply_mode in ('stock', 'atelier')),
  promised_date date
);
create index if not exists siggil_order_lines_order_idx on public.siggil_order_lines(order_id);

create table if not exists public.siggil_stock_reservations (
  id uuid primary key default gen_random_uuid(),
  order_line_id uuid not null references public.siggil_order_lines(id) on delete restrict,
  variant_id uuid not null references public.siggil_product_variants(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  state text not null default 'held' check (state in ('held', 'allocated', 'released', 'expired')),
  expires_at timestamptz not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists siggil_stock_reservation_expiry_idx
  on public.siggil_stock_reservations(state, expires_at);

create table if not exists public.siggil_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.siggil_product_variants(id) on delete restrict,
  order_id uuid references public.siggil_orders(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  movement_type text not null check (movement_type in ('receipt', 'adjustment', 'reservation', 'allocation', 'dispatch', 'return', 'quarantine')),
  physical_delta integer not null default 0,
  quarantined_delta integer not null default 0,
  reserved_delta integer not null default 0,
  allocated_delta integer not null default 0,
  reason text not null check (length(trim(reason)) > 0),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists siggil_inventory_movements_variant_date_idx
  on public.siggil_inventory_movements(variant_id, created_at desc);

create table if not exists public.siggil_production_orders (
  id uuid primary key default gen_random_uuid(),
  order_line_id uuid not null unique references public.siggil_order_lines(id) on delete restrict,
  variant_id uuid not null references public.siggil_product_variants(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  status text not null default 'queued' check (status in ('queued', 'in_progress', 'ready', 'cancelled')),
  due_date date not null,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.siggil_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.siggil_orders(id) on delete restrict,
  provider text not null default 'stripe_checkout' check (provider in ('stripe_checkout')),
  external_session_id text unique,
  external_payment_id text,
  checkout_url text,
  amount_cents bigint not null check (amount_cents >= 0),
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  status text not null default 'not_started'
    check (status in ('not_started', 'pending', 'succeeded', 'failed', 'cancelled', 'refunded', 'review')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists siggil_payments_order_idx on public.siggil_payments(order_id);

create table if not exists public.siggil_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.siggil_orders(id) on delete restrict,
  carrier text not null,
  service_name text not null,
  external_reference text,
  tracking_number text,
  status text not null default 'preparing'
    check (status in ('preparing', 'packed', 'in_transit', 'arrived', 'delivered', 'exception', 'returned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists siggil_shipments_order_idx on public.siggil_shipments(order_id);

create table if not exists public.siggil_shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.siggil_shipments(id) on delete restrict,
  source_event_id text,
  status text not null,
  description text not null default '',
  effective_at timestamptz not null,
  received_at timestamptz not null default now(),
  unique (shipment_id, source_event_id)
);
create index if not exists siggil_shipment_events_date_idx
  on public.siggil_shipment_events(shipment_id, effective_at);

create table if not exists public.siggil_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.siggil_orders(id) on delete restrict,
  status text not null default 'requested'
    check (status in ('requested', 'review', 'approved', 'in_transit', 'received', 'rejected', 'closed')),
  reason text,
  requested_at timestamptz not null default now(),
  due_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  decision text
);

create table if not exists public.siggil_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.siggil_payments(id) on delete restrict,
  return_id uuid references public.siggil_returns(id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null,
  status text not null default 'requested'
    check (status in ('requested', 'processing', 'succeeded', 'failed')),
  external_refund_id text unique,
  created_by uuid references auth.users(id) on delete set null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.siggil_notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.siggil_orders(id) on delete restrict,
  shipment_id uuid references public.siggil_shipments(id) on delete restrict,
  channel text not null check (channel in ('sms', 'whatsapp', 'email')),
  purpose text not null,
  recipient_masked text not null default '',
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'cancelled')),
  provider_reference text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create table if not exists public.siggil_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  entity text not null,
  entity_id uuid,
  action text not null,
  reason text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists siggil_audit_entity_date_idx
  on public.siggil_audit_log(entity, entity_id, created_at desc);

create table if not exists public.siggil_daily_product_views (
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  local_day date not null,
  visitor_hash text not null check (length(visitor_hash) between 32 and 128),
  created_at timestamptz not null default now(),
  primary key (product_id, local_day, visitor_hash)
);
create index if not exists siggil_daily_product_views_rank_idx
  on public.siggil_daily_product_views(local_day, product_id);

drop trigger if exists siggil_categories_touch_updated_at on public.siggil_categories;
create trigger siggil_categories_touch_updated_at before update on public.siggil_categories
for each row execute function siggil_private.touch_updated_at();
drop trigger if exists siggil_products_touch_updated_at on public.siggil_products;
create trigger siggil_products_touch_updated_at before update on public.siggil_products
for each row execute function siggil_private.touch_updated_at();
drop trigger if exists siggil_variants_touch_updated_at on public.siggil_product_variants;
create trigger siggil_variants_touch_updated_at before update on public.siggil_product_variants
for each row execute function siggil_private.touch_updated_at();
drop trigger if exists siggil_hero_touch_updated_at on public.siggil_hero_slides;
create trigger siggil_hero_touch_updated_at before update on public.siggil_hero_slides
for each row execute function siggil_private.touch_updated_at();
drop trigger if exists siggil_settings_touch_updated_at on public.siggil_store_settings;
create trigger siggil_settings_touch_updated_at before update on public.siggil_store_settings
for each row execute function siggil_private.touch_updated_at();

alter table public.siggil_admin_memberships enable row level security;
alter table public.siggil_categories enable row level security;
alter table public.siggil_products enable row level security;
alter table public.siggil_product_variants enable row level security;
alter table public.siggil_product_media enable row level security;
alter table public.siggil_hero_slides enable row level security;
alter table public.siggil_store_settings enable row level security;
alter table public.siggil_shipping_zones enable row level security;
alter table public.siggil_shipping_postcodes enable row level security;
alter table public.siggil_shipping_rates enable row level security;
alter table public.siggil_orders enable row level security;
alter table public.siggil_order_lines enable row level security;
alter table public.siggil_stock_reservations enable row level security;
alter table public.siggil_inventory_movements enable row level security;
alter table public.siggil_production_orders enable row level security;
alter table public.siggil_payments enable row level security;
alter table public.siggil_shipments enable row level security;
alter table public.siggil_shipment_events enable row level security;
alter table public.siggil_returns enable row level security;
alter table public.siggil_refunds enable row level security;
alter table public.siggil_notifications enable row level security;
alter table public.siggil_audit_log enable row level security;
alter table public.siggil_daily_product_views enable row level security;

create policy siggil_membership_self_read on public.siggil_admin_memberships
for select to authenticated
using (user_id = (select auth.uid()) or siggil_private.has_admin_role(array['owner']));
create policy siggil_membership_owner_manage on public.siggil_admin_memberships
for all to authenticated
using (siggil_private.has_admin_role(array['owner']))
with check (siggil_private.has_admin_role(array['owner']));

create policy siggil_categories_public_read on public.siggil_categories
for select to anon, authenticated using (is_active);
create policy siggil_categories_admin_manage on public.siggil_categories
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));

create policy siggil_products_public_read on public.siggil_products
for select to anon, authenticated
using (status = 'published' and published_at is not null and published_at <= now());
create policy siggil_products_admin_manage on public.siggil_products
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));

create policy siggil_variants_public_read on public.siggil_product_variants
for select to anon, authenticated
using (is_active and exists (
  select 1 from public.siggil_products p
  where p.id = product_id and p.status = 'published'
    and p.published_at is not null and p.published_at <= now()
));
create policy siggil_variants_admin_manage on public.siggil_product_variants
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog','operations']))
with check (siggil_private.has_admin_role(array['owner','catalog','operations']));

create policy siggil_media_public_read on public.siggil_product_media
for select to anon, authenticated
using (exists (
  select 1 from public.siggil_products p
  where p.id = product_id and p.status = 'published'
    and p.published_at is not null and p.published_at <= now()
));
create policy siggil_media_admin_manage on public.siggil_product_media
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));

create policy siggil_hero_public_read on public.siggil_hero_slides
for select to anon, authenticated
using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy siggil_hero_admin_manage on public.siggil_hero_slides
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog']))
with check (siggil_private.has_admin_role(array['owner','catalog']));

create policy siggil_settings_public_read on public.siggil_store_settings
for select to anon, authenticated using (singleton);
create policy siggil_settings_admin_manage on public.siggil_store_settings
for all to authenticated
using (siggil_private.has_admin_role(array['owner','catalog','operations']))
with check (siggil_private.has_admin_role(array['owner','catalog','operations']));

create policy siggil_shipping_zones_public_read on public.siggil_shipping_zones
for select to anon, authenticated using (is_active);
create policy siggil_shipping_zones_admin_manage on public.siggil_shipping_zones
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_postcodes_public_read on public.siggil_shipping_postcodes
for select to anon, authenticated
using (exists (select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active));
create policy siggil_shipping_postcodes_admin_manage on public.siggil_shipping_postcodes
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipping_rates_public_read on public.siggil_shipping_rates
for select to anon, authenticated
using (is_active and valid_from <= now() and (valid_until is null or valid_until > now())
  and exists (select 1 from public.siggil_shipping_zones z where z.id = zone_id and z.is_active));
create policy siggil_shipping_rates_admin_manage on public.siggil_shipping_rates
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));

create policy siggil_orders_admin_read on public.siggil_orders
for select to authenticated
using (siggil_private.has_admin_role(array['owner','operations','support','finance']));
create policy siggil_orders_admin_update on public.siggil_orders
for update to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_order_lines_admin_read on public.siggil_order_lines
for select to authenticated
using (siggil_private.has_admin_role(array['owner','operations','support','finance']));
create policy siggil_stock_reservations_admin_read on public.siggil_stock_reservations
for select to authenticated using (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_inventory_admin_read on public.siggil_inventory_movements
for select to authenticated using (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_production_admin_manage on public.siggil_production_orders
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_payments_admin_read on public.siggil_payments
for select to authenticated using (siggil_private.has_admin_role(array['owner','finance']));
create policy siggil_shipments_admin_manage on public.siggil_shipments
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_shipment_events_admin_manage on public.siggil_shipment_events
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations']))
with check (siggil_private.has_admin_role(array['owner','operations']));
create policy siggil_returns_admin_manage on public.siggil_returns
for all to authenticated
using (siggil_private.has_admin_role(array['owner','operations','support']))
with check (siggil_private.has_admin_role(array['owner','operations','support']));
create policy siggil_refunds_finance_manage on public.siggil_refunds
for all to authenticated
using (siggil_private.has_admin_role(array['owner','finance']))
with check (siggil_private.has_admin_role(array['owner','finance']));
create policy siggil_notifications_admin_read on public.siggil_notifications
for select to authenticated
using (siggil_private.has_admin_role(array['owner','operations','support']));
create policy siggil_audit_owner_read on public.siggil_audit_log
for select to authenticated using (siggil_private.has_admin_role(array['owner']));
create policy siggil_views_owner_read on public.siggil_daily_product_views
for select to authenticated using (siggil_private.has_admin_role(array['owner','catalog']));

grant select on public.siggil_categories, public.siggil_products,
  public.siggil_product_variants, public.siggil_product_media,
  public.siggil_hero_slides, public.siggil_store_settings,
  public.siggil_shipping_zones, public.siggil_shipping_postcodes,
  public.siggil_shipping_rates to anon, authenticated;
grant select, insert, update, delete on public.siggil_admin_memberships,
  public.siggil_categories, public.siggil_products, public.siggil_product_variants,
  public.siggil_product_media, public.siggil_hero_slides,
  public.siggil_store_settings, public.siggil_shipping_zones,
  public.siggil_shipping_postcodes, public.siggil_shipping_rates,
  public.siggil_orders, public.siggil_order_lines, public.siggil_stock_reservations,
  public.siggil_inventory_movements, public.siggil_production_orders,
  public.siggil_payments, public.siggil_shipments, public.siggil_shipment_events,
  public.siggil_returns, public.siggil_refunds, public.siggil_notifications,
  public.siggil_audit_log, public.siggil_daily_product_views to authenticated;
grant select, insert, update, delete on public.siggil_admin_memberships,
  public.siggil_categories, public.siggil_products, public.siggil_product_variants,
  public.siggil_product_media, public.siggil_hero_slides,
  public.siggil_store_settings, public.siggil_shipping_zones,
  public.siggil_shipping_postcodes, public.siggil_shipping_rates,
  public.siggil_orders, public.siggil_order_lines, public.siggil_stock_reservations,
  public.siggil_inventory_movements, public.siggil_production_orders,
  public.siggil_payments, public.siggil_shipments, public.siggil_shipment_events,
  public.siggil_returns, public.siggil_refunds, public.siggil_notifications,
  public.siggil_audit_log, public.siggil_daily_product_views to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('siggil-product-media', 'siggil-product-media', true, 12582912,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists siggil_product_media_public_read on storage.objects;
create policy siggil_product_media_public_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'siggil-product-media');
drop policy if exists siggil_product_media_admin_insert on storage.objects;
create policy siggil_product_media_admin_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'siggil-product-media'
  and siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_product_media_admin_update on storage.objects;
create policy siggil_product_media_admin_update on storage.objects
for update to authenticated
using (bucket_id = 'siggil-product-media'
  and siggil_private.has_admin_role(array['owner','catalog']))
with check (bucket_id = 'siggil-product-media'
  and siggil_private.has_admin_role(array['owner','catalog']));
drop policy if exists siggil_product_media_admin_delete on storage.objects;
create policy siggil_product_media_admin_delete on storage.objects
for delete to authenticated
using (bucket_id = 'siggil-product-media'
  and siggil_private.has_admin_role(array['owner','catalog']));
