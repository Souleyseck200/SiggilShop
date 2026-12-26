-- Operational records for the SIGGIL back office.
-- Demo rows are explicitly tagged in storage so they can be removed before launch.

alter table public.siggil_orders
  add column if not exists is_demo boolean not null default false,
  add column if not exists demo_key text unique,
  add column if not exists operation_key text unique;

create or replace function siggil_private.next_order_reference()
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 5));
    exit when not exists (select 1 from public.siggil_orders o where o.reference = candidate);
  end loop;
  return candidate;
end;
$$;
revoke all on function siggil_private.next_order_reference() from public;
grant execute on function siggil_private.next_order_reference() to anon, authenticated, service_role;
alter table public.siggil_orders alter column reference set default siggil_private.next_order_reference();

alter table public.siggil_payments drop constraint if exists siggil_payments_provider_check;
alter table public.siggil_payments add constraint siggil_payments_provider_check
  check (provider = any (array['stripe_checkout','cash','bank_transfer','manual','demo_card']));

create table if not exists public.siggil_financial_transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 5))
    check (reference ~ '^[A-F0-9]{5}$'),
  kind text not null check (kind in (
    'product_sale','shipping_income','discount','payment_fee','refund',
    'inventory_purchase','atelier_cost','shipping_cost','tax','operating_expense','other_income','adjustment'
  )),
  direction text not null check (direction in ('income','expense')),
  category text not null check (length(trim(category)) between 2 and 80),
  description text not null check (length(trim(description)) between 2 and 500),
  amount_cents bigint not null check (amount_cents > 0),
  currency char(3) not null default 'EUR' check (currency = 'EUR'),
  status text not null default 'posted' check (status in ('draft','posted','void')),
  source text not null default 'manual' check (source in ('manual','order','payment','refund','inventory','atelier')),
  order_id uuid references public.siggil_orders(id) on delete set null,
  payment_id uuid references public.siggil_payments(id) on delete set null,
  source_reference text,
  occurred_at timestamptz not null default now(),
  is_demo boolean not null default false,
  idempotency_key text unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists siggil_financial_transactions_date_idx
  on public.siggil_financial_transactions(occurred_at desc, status, kind);
create index if not exists siggil_financial_transactions_order_idx
  on public.siggil_financial_transactions(order_id) where order_id is not null;
alter table public.siggil_financial_transactions enable row level security;
drop policy if exists siggil_financial_transactions_admin_read on public.siggil_financial_transactions;
create policy siggil_financial_transactions_admin_read on public.siggil_financial_transactions
  for select to authenticated using (siggil_private.has_admin_role(array['owner','finance']));
drop policy if exists siggil_financial_transactions_admin_insert on public.siggil_financial_transactions;
create policy siggil_financial_transactions_admin_insert on public.siggil_financial_transactions
  for insert to authenticated with check (siggil_private.has_admin_role(array['owner','finance']));
drop policy if exists siggil_financial_transactions_admin_update on public.siggil_financial_transactions;
create policy siggil_financial_transactions_admin_update on public.siggil_financial_transactions
  for update to authenticated using (siggil_private.has_admin_role(array['owner','finance']))
  with check (siggil_private.has_admin_role(array['owner','finance']));
grant select, insert, update on public.siggil_financial_transactions to authenticated;

create table if not exists public.siggil_site_visits (
  local_day date not null default (now() at time zone 'Europe/Madrid')::date,
  page_path text not null check (length(page_path) between 1 and 160),
  request_count bigint not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (local_day, page_path)
);
alter table public.siggil_site_visits enable row level security;
drop policy if exists siggil_site_visits_admin_read on public.siggil_site_visits;
create policy siggil_site_visits_admin_read on public.siggil_site_visits
  for select to authenticated using (siggil_private.has_admin_role(array['owner','finance','catalog','operations','support']));
grant select on public.siggil_site_visits to authenticated;

create or replace function public.siggil_record_site_visit(p_path text)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare normalized_path text;
begin
  normalized_path := left(trim(coalesce(p_path, '/')), 160);
  if normalized_path !~ '^(/[a-zA-Z0-9/_-]*)?$'
    or normalized_path ~* '^/(sgl7f3c9a2d|admin|auth)(/|$)' then
    return;
  end if;
  insert into public.siggil_site_visits(local_day, page_path, request_count, updated_at)
  values ((now() at time zone 'Europe/Madrid')::date, coalesce(nullif(normalized_path, ''), '/'), 1, now())
  on conflict (local_day, page_path) do update
    set request_count = public.siggil_site_visits.request_count + 1, updated_at = now();
end;
$$;
revoke all on function public.siggil_record_site_visit(text) from public;
grant execute on function public.siggil_record_site_visit(text) to anon, authenticated;

create or replace function public.siggil_admin_record_offline_sale(
  p_variant_id uuid,
  p_quantity integer,
  p_buyer_name text,
  p_buyer_phone text,
  p_shipping_address jsonb,
  p_payment_method text,
  p_operation_key text
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.siggil_product_variants%rowtype;
  p public.siggil_products%rowtype;
  o public.siggil_orders%rowtype;
  line_id uuid;
  total bigint;
begin
  if not siggil_private.has_admin_role(array['owner','operations']) then
    raise exception 'admin_role_required' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 50
    or length(trim(coalesce(p_buyer_name, ''))) not between 2 and 160
    or length(trim(coalesce(p_buyer_phone, ''))) not between 3 and 40
    or jsonb_typeof(p_shipping_address) <> 'object'
    or p_payment_method not in ('cash','bank_transfer')
    or p_operation_key is null or length(trim(p_operation_key)) not between 16 and 120 then
    raise exception 'invalid_offline_sale' using errcode = '22023';
  end if;
  select * into o from public.siggil_orders where operation_key = p_operation_key;
  if found then
    return jsonb_build_object('replayed', true, 'id', o.id, 'reference', o.reference, 'total_cents', o.total_cents);
  end if;
  select * into v from public.siggil_product_variants where id = p_variant_id and is_active for update;
  if not found then raise exception 'variant_not_available' using errcode = 'P0002'; end if;
  if v.physical_units - v.quarantined_units - v.reserved_units - v.allocated_units < p_quantity then
    raise exception 'insufficient_physical_stock' using errcode = '23514';
  end if;
  select * into p from public.siggil_products where id = v.product_id and status = 'published';
  if not found then raise exception 'product_not_published' using errcode = 'P0002'; end if;
  total := p.price_cents * p_quantity;
  insert into public.siggil_orders(
    status, buyer_name, buyer_phone, shipping_address, currency, subtotal_cents,
    discount_cents, shipping_cents, total_cents, terms_version, terms_accepted_at, operation_key
  ) values (
    'paid', trim(p_buyer_name), trim(p_buyer_phone), p_shipping_address, 'EUR', total,
    0, 0, total, 'offline-sale', now(), p_operation_key
  ) returning * into o;
  insert into public.siggil_order_lines(
    order_id, variant_id, sku_snapshot, product_name_es_snapshot, product_name_fr_snapshot,
    color_snapshot, size_snapshot, quantity, unit_price_cents, discount_cents, line_total_cents, supply_mode
  ) values (
    o.id, v.id, v.sku, p.name_es, p.name_fr, v.color_fr, v.size_code,
    p_quantity, p.price_cents, 0, total, 'stock'
  ) returning id into line_id;
  update public.siggil_product_variants set physical_units = physical_units - p_quantity, updated_at = now() where id = v.id;
  insert into public.siggil_inventory_movements(
    variant_id, order_id, actor_id, movement_type, physical_delta, reason, idempotency_key
  ) values (v.id, o.id, auth.uid(), 'dispatch', -p_quantity, 'Vente hors ligne ' || o.reference, 'offline:' || p_operation_key);
  insert into public.siggil_payments(order_id, provider, amount_cents, currency, status, idempotency_key)
  values (o.id, p_payment_method, total, 'EUR', 'succeeded', 'offline-payment:' || p_operation_key);
  insert into public.siggil_financial_transactions(
    kind, direction, category, description, amount_cents, source, order_id, source_reference, created_by, idempotency_key
  ) values (
    'product_sale', 'income', 'Vente boutique', 'Vente hors ligne ' || o.reference,
    total, 'order', o.id, o.reference, auth.uid(), 'offline-ledger:' || p_operation_key
  );
  insert into public.siggil_audit_log(actor_id, entity, entity_id, action, reason, metadata)
  values (auth.uid(), 'order', o.id, 'offline_sale_recorded', 'Vente physique',
    jsonb_build_object('reference', o.reference, 'variant_id', v.id, 'quantity', p_quantity, 'total_cents', total));
  return jsonb_build_object('replayed', false, 'id', o.id, 'reference', o.reference, 'total_cents', total, 'line_id', line_id);
end;
$$;
revoke all on function public.siggil_admin_record_offline_sale(uuid, integer, text, text, jsonb, text, text) from public, anon;
grant execute on function public.siggil_admin_record_offline_sale(uuid, integer, text, text, jsonb, text, text) to authenticated;

update public.siggil_store_settings
set shipping_fee_cents = 490,
    free_shipping_from_cents = 9000,
    updated_at = now()
where singleton = true and free_shipping_from_cents is null;
