alter table public.siggil_orders
  add column if not exists buyer_email text;

alter table public.siggil_orders
  drop constraint if exists siggil_orders_buyer_email_check;
alter table public.siggil_orders
  add constraint siggil_orders_buyer_email_check
  check (buyer_email is null or (length(buyer_email) between 5 and 254 and buyer_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'));

create table if not exists public.siggil_stripe_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);
alter table public.siggil_stripe_events enable row level security;
revoke all on public.siggil_stripe_events from public, anon, authenticated;
grant select, insert on public.siggil_stripe_events to service_role;

create table if not exists public.siggil_email_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.siggil_orders(id) on delete restrict,
  recipient_email text not null check (length(recipient_email) between 5 and 254),
  purpose text not null check (purpose in ('payment_receipt','order_status')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  provider_reference text,
  last_error text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists siggil_email_outbox_pending_idx
  on public.siggil_email_outbox(status, created_at) where status <> 'sent';
alter table public.siggil_email_outbox enable row level security;
revoke all on public.siggil_email_outbox from public, anon, authenticated;
grant select on public.siggil_email_outbox to authenticated;
grant select, insert, update on public.siggil_email_outbox to service_role;
create policy siggil_email_outbox_admin_read on public.siggil_email_outbox
  for select to authenticated
  using (siggil_private.has_admin_role(array['owner','finance','support']));

create or replace function public.siggil_public_create_checkout_order(
  p_items jsonb,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text,
  p_shipping_address jsonb,
  p_terms_version text,
  p_terms_accepted boolean,
  p_operation_key text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  settings public.siggil_store_settings%rowtype;
  variant public.siggil_product_variants%rowtype;
  product public.siggil_products%rowtype;
  order_row public.siggil_orders%rowtype;
  item jsonb;
  line jsonb;
  line_id uuid;
  sku_value text;
  quantity_value integer;
  supply_value text;
  subtotal_value bigint := 0;
  shipping_value bigint := 0;
  token_value text;
  line_payload jsonb := '[]'::jsonb;
  reservation public.siggil_stock_reservations%rowtype;
begin
  if p_operation_key is null or p_operation_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_checkout_key' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operation_key, 0));
  select * into order_row from public.siggil_orders where operation_key = p_operation_key;
  if found then
    return jsonb_build_object('order_id', order_row.id, 'reference', order_row.reference,
      'total_cents', order_row.total_cents, 'currency', order_row.currency,
      'guest_access_token', p_operation_key, 'replayed', true);
  end if;

  select * into settings from public.siggil_store_settings where singleton = true;
  if not found or not settings.checkout_enabled or settings.payment_provider <> 'stripe_checkout' then
    raise exception 'checkout_not_configured' using errcode = '55000';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20
    or length(trim(coalesce(p_buyer_name, ''))) not between 2 and 160
    or lower(trim(coalesce(p_buyer_email, ''))) !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    or length(trim(coalesce(p_buyer_phone, ''))) not between 6 and 40
    or jsonb_typeof(p_shipping_address) <> 'object'
    or length(trim(coalesce(p_shipping_address ->> 'address_line1', ''))) not between 3 and 160
    or length(trim(coalesce(p_shipping_address ->> 'postal_code', ''))) not between 2 and 20
    or length(trim(coalesce(p_shipping_address ->> 'city', ''))) not between 2 and 100
    or length(trim(coalesce(p_shipping_address ->> 'country', ''))) not between 2 and 2
    or p_terms_accepted is distinct from true
    or length(trim(coalesce(p_terms_version, ''))) not between 2 and 80 then
    raise exception 'invalid_checkout_details' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where (x.value ->> 'sku') is null)
    or (select count(*) from jsonb_array_elements(p_items) x) <>
       (select count(distinct x.value ->> 'sku') from jsonb_array_elements(p_items) x) then
    raise exception 'duplicate_or_missing_checkout_sku' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_items) order by value ->> 'sku' loop
    sku_value := upper(trim(item ->> 'sku'));
    begin
      quantity_value := (item ->> 'quantity')::integer;
    exception when others then
      raise exception 'invalid_checkout_quantity' using errcode = '22023';
    end;
    if length(sku_value) not between 1 and 5 or quantity_value not between 1 and 10 then
      raise exception 'invalid_checkout_line' using errcode = '22023';
    end if;

    select v.* into variant
    from public.siggil_product_variants v
    where v.sku = sku_value and v.is_active
    for update;
    if not found then raise exception 'variant_unavailable' using errcode = 'P0002'; end if;
    select p.* into product from public.siggil_products p
    where p.id = variant.product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now();
    if not found then raise exception 'product_unavailable' using errcode = 'P0002'; end if;

    if variant.physical_units - variant.quarantined_units - variant.reserved_units - variant.allocated_units >= quantity_value then
      supply_value := 'stock';
    elsif variant.made_to_order_enabled and variant.production_quota - variant.production_reserved >= quantity_value then
      supply_value := 'atelier';
    else
      raise exception 'insufficient_stock:%', sku_value using errcode = '23514';
    end if;
    subtotal_value := subtotal_value + product.price_cents * quantity_value;
    line_payload := line_payload || jsonb_build_array(jsonb_build_object(
      'variant_id', variant.id, 'sku', variant.sku, 'product_id', product.id,
      'product_name_es', product.name_es, 'product_name_fr', product.name_fr,
      'color', case when variant.color_fr <> '' then variant.color_fr else variant.color_es end,
      'size', variant.size_code, 'quantity', quantity_value,
      'unit_price_cents', product.price_cents, 'line_total_cents', product.price_cents * quantity_value,
      'supply_mode', supply_value,
      'promised_date', case when supply_value = 'atelier' then (current_date + variant.production_days) else null end
    ));
  end loop;
  if settings.free_shipping_from_cents is not null and subtotal_value >= settings.free_shipping_from_cents then
    shipping_value := 0;
  else
    shipping_value := settings.shipping_fee_cents;
  end if;
  token_value := p_operation_key;

  insert into public.siggil_orders(
    guest_access_hash, status, buyer_name, buyer_email, buyer_phone, shipping_address,
    currency, subtotal_cents, discount_cents, shipping_cents, total_cents,
    terms_version, terms_accepted_at, operation_key
  ) values (
    extensions.digest(convert_to(token_value, 'UTF8'), 'sha256'), 'awaiting_payment',
    trim(p_buyer_name), lower(trim(p_buyer_email)), trim(p_buyer_phone), p_shipping_address,
    'EUR', subtotal_value, 0, shipping_value, subtotal_value + shipping_value,
    trim(p_terms_version), now(), p_operation_key
  ) returning * into order_row;

  for line in select value from jsonb_array_elements(line_payload) loop
    insert into public.siggil_order_lines(
      order_id, variant_id, sku_snapshot, product_name_es_snapshot, product_name_fr_snapshot,
      color_snapshot, size_snapshot, quantity, unit_price_cents, discount_cents,
      line_total_cents, supply_mode, promised_date
    ) values (
      order_row.id, (line ->> 'variant_id')::uuid, line ->> 'sku', line ->> 'product_name_es',
      coalesce(line ->> 'product_name_fr', ''), line ->> 'color', line ->> 'size',
      (line ->> 'quantity')::integer, (line ->> 'unit_price_cents')::bigint, 0,
      (line ->> 'line_total_cents')::bigint, line ->> 'supply_mode',
      nullif(line ->> 'promised_date', '')::date
    ) returning id into line_id;

    if line ->> 'supply_mode' = 'stock' then
      update public.siggil_product_variants
      set reserved_units = reserved_units + (line ->> 'quantity')::integer, updated_at = now()
      where id = (line ->> 'variant_id')::uuid;
    else
      update public.siggil_product_variants
      set production_reserved = production_reserved + (line ->> 'quantity')::integer, updated_at = now()
      where id = (line ->> 'variant_id')::uuid;
    end if;

    insert into public.siggil_stock_reservations(order_line_id, variant_id, quantity, state, expires_at, idempotency_key)
    values (line_id, (line ->> 'variant_id')::uuid, (line ->> 'quantity')::integer,
      'held', now() + interval '20 minutes', 'checkout:' || p_operation_key || ':' || (line ->> 'sku'));
  end loop;

  insert into public.siggil_payments(order_id, provider, amount_cents, currency, status, idempotency_key)
  values (order_row.id, 'stripe_checkout', order_row.total_cents, 'EUR', 'pending', 'stripe:' || p_operation_key);

  return jsonb_build_object('order_id', order_row.id, 'reference', order_row.reference,
    'total_cents', order_row.total_cents, 'currency', order_row.currency,
    'guest_access_token', token_value, 'lines', line_payload, 'replayed', false);
end;
$$;
revoke all on function public.siggil_public_create_checkout_order(jsonb,text,text,text,jsonb,text,boolean,text) from public, anon, authenticated;
grant execute on function public.siggil_public_create_checkout_order(jsonb,text,text,text,jsonb,text,boolean,text) to service_role;

create or replace function public.siggil_confirm_stripe_payment(
  p_event_id text,
  p_event_type text,
  p_session_id text,
  p_payment_intent text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  payment_row public.siggil_payments%rowtype;
  order_row public.siggil_orders%rowtype;
  line_row public.siggil_order_lines%rowtype;
  reservation public.siggil_stock_reservations%rowtype;
  missing_hold boolean;
begin
  if auth.role() <> 'service_role' then raise exception 'service_role_required' using errcode = '42501'; end if;
  if p_event_id is null or length(p_event_id) not between 8 and 160
    or p_session_id is null or length(p_session_id) not between 8 and 255
    or p_event_type not in ('checkout.session.completed','checkout.session.async_payment_succeeded') then
    raise exception 'invalid_stripe_event' using errcode = '22023';
  end if;
  insert into public.siggil_stripe_events(event_id,event_type) values (p_event_id,p_event_type)
  on conflict (event_id) do nothing;
  if not found then return jsonb_build_object('duplicate',true); end if;

  select * into payment_row from public.siggil_payments
  where external_session_id = p_session_id for update;
  if not found then raise exception 'payment_session_missing' using errcode = 'P0002'; end if;
  select * into order_row from public.siggil_orders where id = payment_row.order_id for update;
  if order_row.status in ('paid','preparing','packed','in_transit','arrived','delivered') then
    return jsonb_build_object('duplicate',true,'order_id',order_row.id,'reference',order_row.reference,'status',order_row.status);
  end if;

  select exists (
    select 1 from public.siggil_order_lines l
    left join public.siggil_stock_reservations r on r.order_line_id = l.id
    where l.order_id = order_row.id and (r.id is null or r.state <> 'held')
  ) into missing_hold;

  update public.siggil_payments set status = 'succeeded', external_payment_id = p_payment_intent, updated_at = now()
  where id = payment_row.id;
  if missing_hold then
    update public.siggil_orders set status = 'review', updated_at = now() where id = order_row.id;
  else
    for line_row in select * from public.siggil_order_lines where order_id = order_row.id loop
      select * into reservation from public.siggil_stock_reservations where order_line_id = line_row.id for update;
      if line_row.supply_mode = 'stock' then
        update public.siggil_product_variants
        set reserved_units = reserved_units - line_row.quantity,
            allocated_units = allocated_units + line_row.quantity,
            updated_at = now()
        where id = line_row.variant_id and reserved_units >= line_row.quantity;
        if not found then
          update public.siggil_orders set status = 'review', updated_at = now() where id = order_row.id;
          missing_hold := true;
          exit;
        end if;
        insert into public.siggil_inventory_movements(variant_id,order_id,movement_type,reserved_delta,allocated_delta,reason,idempotency_key)
        values (line_row.variant_id,order_row.id,'allocation',-line_row.quantity,line_row.quantity,
          'Paiement confirmé ' || order_row.reference,'stripe-allocation:' || line_row.id::text)
        on conflict (idempotency_key) do nothing;
      else
        insert into public.siggil_production_orders(order_line_id,variant_id,quantity,status,due_date)
        values (line_row.id,line_row.variant_id,line_row.quantity,'queued',coalesce(line_row.promised_date,current_date))
        on conflict (order_line_id) do nothing;
      end if;
      update public.siggil_stock_reservations set state = 'allocated' where id = reservation.id;
    end loop;
    if not missing_hold then update public.siggil_orders set status = 'paid', updated_at = now() where id = order_row.id; end if;
  end if;

  insert into public.siggil_financial_transactions(kind,direction,category,description,amount_cents,source,order_id,payment_id,source_reference,idempotency_key)
  values ('product_sale','income','Ventes produits','Commande ' || order_row.reference,
    greatest(order_row.subtotal_cents-order_row.discount_cents,0),'payment',order_row.id,payment_row.id,order_row.reference,
    'stripe-sale:' || order_row.id::text)
  on conflict (idempotency_key) do nothing;
  if order_row.shipping_cents > 0 then
    insert into public.siggil_financial_transactions(kind,direction,category,description,amount_cents,source,order_id,payment_id,source_reference,idempotency_key)
    values ('shipping_income','income','Livraison','Livraison ' || order_row.reference,order_row.shipping_cents,
      'payment',order_row.id,payment_row.id,order_row.reference,'stripe-shipping:' || order_row.id::text)
    on conflict (idempotency_key) do nothing;
  end if;
  if order_row.buyer_email is not null then
    insert into public.siggil_email_outbox(order_id,recipient_email,purpose,payload,idempotency_key)
    values (order_row.id,order_row.buyer_email,'payment_receipt',jsonb_build_object('reference',order_row.reference),
      'receipt:' || order_row.id::text)
    on conflict (idempotency_key) do nothing;
  end if;
  insert into public.siggil_audit_log(entity,entity_id,action,reason,metadata)
  values ('order',order_row.id,case when missing_hold then 'payment_needs_review' else 'payment_confirmed' end,
    'Webhook Stripe vérifié',jsonb_build_object('stripe_event_id',p_event_id,'payment_intent',p_payment_intent));
  return jsonb_build_object('duplicate',false,'order_id',order_row.id,'reference',order_row.reference,
    'status',case when missing_hold then 'review' else 'paid' end,'email_queued',order_row.buyer_email is not null);
end;
$$;
revoke all on function public.siggil_confirm_stripe_payment(text,text,text,text) from public, anon, authenticated;
grant execute on function public.siggil_confirm_stripe_payment(text,text,text,text) to service_role;
