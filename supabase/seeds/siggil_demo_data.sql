-- Re-runnable showcase data for the admin workspace.
-- Orders and ledger rows carry is_demo=true and use demo_key so they can be removed
-- without touching the catalog or any orders created by real customers.
begin;

-- Keep the sample catalogue categories aligned with the actual product families.
update public.siggil_categories
set slug = 'sweats-zipper',
    name_es = 'Sudaderas con cremallera',
    name_fr = 'Sweats zippés',
    description_es = 'Sudaderas oversize con cremallera, confeccionadas para la colección SIGGIL.',
    description_fr = 'Sweats oversize zippés, conçus pour les collections SIGGIL.',
    image_path = 'migrated/1798249403323-front.webp',
    image_alt_es = 'Hoodie negro SIGGIL con cremallera visto de frente',
    image_alt_fr = 'Hoodie noir SIGGIL zippé vu de face',
    seo_title_es = 'Sudaderas con cremallera SIGGIL',
    seo_title_fr = 'Sweats zippés SIGGIL',
    seo_description_es = 'Sudaderas oversize con cremallera de la colección SIGGIL.',
    seo_description_fr = 'Sweats oversize zippés de la collection SIGGIL.',
    is_active = true,
    sort_order = 1,
    updated_at = now()
where public_code = 'CAT02';

update public.siggil_categories set sort_order = 0, updated_at = now() where public_code = 'CAT01';
update public.siggil_categories set sort_order = 2, updated_at = now() where public_code = 'CAT03';
update public.siggil_categories set sort_order = 3, updated_at = now() where public_code = 'CAT04';
update public.siggil_categories set sort_order = 4, updated_at = now() where public_code = 'CAT05';

update public.siggil_products p
set category_id = c.id, updated_at = now()
from public.siggil_categories c
where c.public_code = 'CAT02' and p.slug = 'hoodie-zip-siggil-en-la-mente-noir';

insert into public.siggil_collections(public_code, slug, name_es, name_fr, description_es, description_fr, is_active, sort_order)
values ('DRP01', 'drop-fin-de-saison', 'Drop de fin de saison', 'Drop de fin de saison',
  'Piezas de invierno seleccionadas para el drop.', 'Pieces de saison selectionnees pour le drop.', true, 1)
on conflict (slug) do update set name_es = excluded.name_es, name_fr = excluded.name_fr,
  description_es = excluded.description_es, description_fr = excluded.description_fr,
  is_active = true, updated_at = now();

insert into public.siggil_collection_products(collection_id, product_id, sort_order)
select c.id, p.id, p.sort_order
from public.siggil_collections c
cross join lateral (
  select id, row_number() over (order by published_at desc nulls last, slug) as sort_order
  from public.siggil_products where status = 'published' order by published_at desc nulls last, slug limit 4
) p
where c.slug = 'drop-fin-de-saison'
on conflict (collection_id, product_id) do nothing;

insert into public.siggil_discounts(code, discount_type, amount, minimum_order_cents, max_redemptions, redemption_count, starts_at, ends_at, is_active)
values ('SIGGIL10', 'percentage', 10, 5000, 50, 6, now() - interval '20 days', now() + interval '45 days', true)
on conflict (code) do update set is_active = true, updated_at = now();

update public.siggil_store_settings
set shipping_fee_cents = 490, free_shipping_from_cents = 9000, updated_at = now()
where singleton = true;

update public.siggil_product_variants
set made_to_order_enabled = true, production_days = 8, production_quota = greatest(production_quota, 4), updated_at = now()
where sku = 'HZP03';

do $$
declare
  sample record;
  product_row public.siggil_products%rowtype;
  variant_row public.siggil_product_variants%rowtype;
  order_row public.siggil_orders%rowtype;
  order_line_id uuid;
  payment_id uuid;
  shipment_id uuid;
  product_total bigint;
  discount_total bigint;
  shipping_total bigint;
  payment_state text;
  shipment_state text;
  due_day date;
begin
  for sample in
    select * from (values
      ('D01', 'bonnet-siggil-logo-duo', 'BON01', 2, 'delivered', 'stock', 'Lucía Martín', '28014', 'Madrid', 18, 0),
      ('D02', 'hoodie-zip-siggil-en-la-mente-noir', 'HZP02', 1, 'delivered', 'stock', 'Diego Navarro', '08003', 'Barcelona', 14, 0),
      ('D03', 'pantalon-cargo-oversize-arena', 'CAR02', 1, 'in_transit', 'stock', 'Nerea Campos', '46002', 'Valencia', 6, 0),
      ('D04', 'hoodie-oversize-gris', 'HGR03', 2, 'preparing', 'stock', 'Álvaro Ríos', '41001', 'Sevilla', 4, 0),
      ('D05', 'pull-maille-oversize-gris', 'PUL03', 1, 'returned', 'stock', 'Marta Soler', '50001', 'Zaragoza', 23, 0),
      ('D06', 'bonnet-siggil-logo-duo', 'BON02', 1, 'awaiting_payment', 'stock', 'Irene Vega', '03001', 'Alicante', 1, 0),
      ('D07', 'hoodie-zip-siggil-en-la-mente-noir', 'HZP03', 1, 'paid', 'atelier', 'Hugo Reyes', '29015', 'Málaga', 2, 0),
      ('D08', 'pantalon-cargo-oversize-arena', 'CAR03', 2, 'packed', 'stock', 'Clara Molina', '33003', 'Oviedo', 1, 0),
      ('D09', 'hoodie-oversize-gris', 'HGR02', 1, 'delivered', 'stock', 'Leo Castillo', '03002', 'Alicante', 10, 0),
      ('D10', 'pull-maille-oversize-gris', 'PUL02', 1, 'paid', 'stock', 'Sofía Gil', '15003', 'A Coruña', 3, 0)
    ) as s(demo_key, product_slug, sku, quantity, order_status, supply_mode, buyer_name, postcode, city, age_days, discount_cents)
  loop
    if exists (select 1 from public.siggil_orders where demo_key = 'siggil-' || sample.demo_key) then
      continue;
    end if;

    select * into product_row from public.siggil_products where slug = sample.product_slug and status = 'published';
    select * into variant_row from public.siggil_product_variants where sku = sample.sku and is_active;
    if product_row.id is null or variant_row.id is null then
      raise exception 'Showcase seed cannot find product or variant %', sample.sku;
    end if;

    product_total := product_row.price_cents * sample.quantity;
    discount_total := sample.discount_cents;
    shipping_total := case when product_total - discount_total >= 9000 then 0 else 490 end;
    payment_state := case when sample.order_status = 'awaiting_payment' then 'pending' when sample.order_status = 'cancelled' then 'cancelled' else 'succeeded' end;
    shipment_state := case sample.order_status
      when 'delivered' then 'delivered'
      when 'returned' then 'returned'
      when 'in_transit' then 'in_transit'
      when 'arrived' then 'arrived'
      when 'packed' then 'packed'
      else 'preparing' end;
    due_day := (current_date - sample.age_days + 9);

    insert into public.siggil_orders(
      status, buyer_name, buyer_phone, shipping_address, currency, subtotal_cents, discount_cents,
      shipping_cents, total_cents, terms_version, terms_accepted_at, created_at, updated_at, is_demo, demo_key
    ) values (
      sample.order_status, sample.buyer_name, '000000000',
      jsonb_build_object('line1', 'Calle de la Moda 12', 'postal_code', sample.postcode, 'city', sample.city, 'country', 'ES'),
      'EUR', product_total, discount_total, shipping_total, product_total - discount_total + shipping_total,
      'showcase-2026-12', now() - make_interval(days => sample.age_days),
      now() - make_interval(days => sample.age_days), now() - make_interval(days => greatest(0, sample.age_days - 1)),
      true, 'siggil-' || sample.demo_key
    ) returning * into order_row;

    insert into public.siggil_order_lines(
      order_id, variant_id, sku_snapshot, product_name_es_snapshot, product_name_fr_snapshot,
      color_snapshot, size_snapshot, quantity, unit_price_cents, discount_cents, line_total_cents,
      supply_mode, promised_date
    ) values (
      order_row.id, variant_row.id, variant_row.sku, product_row.name_es, product_row.name_fr,
      variant_row.color_fr, variant_row.size_code, sample.quantity, product_row.price_cents,
      discount_total, product_total - discount_total, sample.supply_mode,
      case when sample.supply_mode = 'atelier' then due_day else null end
    ) returning id into order_line_id;

    if sample.supply_mode = 'atelier' then
      insert into public.siggil_production_orders(order_line_id, variant_id, quantity, status, due_date, created_at, updated_at)
      values (order_line_id, variant_row.id, sample.quantity, 'in_progress', due_day, now() - make_interval(days => sample.age_days), now());
    elsif sample.order_status not in ('awaiting_payment','cancelled') then
      update public.siggil_product_variants
      set physical_units = physical_units - sample.quantity, updated_at = now()
      where id = variant_row.id;
      insert into public.siggil_inventory_movements(variant_id, order_id, movement_type, physical_delta, reason, idempotency_key, created_at)
      values (variant_row.id, order_row.id, 'dispatch', -sample.quantity, 'Commande ' || order_row.reference,
        'demo:' || sample.demo_key || ':sale', order_row.created_at);
    end if;

    insert into public.siggil_payments(order_id, provider, amount_cents, currency, status, idempotency_key, created_at, updated_at)
    values (order_row.id, 'demo_card', order_row.total_cents, 'EUR', payment_state,
      'demo:' || sample.demo_key || ':payment', order_row.created_at, order_row.updated_at)
    returning id into payment_id;

    if sample.order_status not in ('awaiting_payment','cancelled') then
      insert into public.siggil_shipments(order_id, carrier, service_name, external_reference, tracking_number, status, created_at, updated_at)
      values (order_row.id, 'Correos', 'Península estándar', 'SIG-' || order_row.reference,
        'ES' || order_row.reference || '26', shipment_state, order_row.created_at, order_row.updated_at)
      returning id into shipment_id;
      insert into public.siggil_shipment_events(shipment_id, source_event_id, status, description, effective_at)
      values (shipment_id, 'event-' || order_row.reference, shipment_state,
        case shipment_state when 'delivered' then 'Entregado en la dirección indicada' when 'in_transit' then 'En tránsito hacia el destino' when 'packed' then 'Paquete preparado para recogida' when 'returned' then 'Devolución recibida en almacén' else 'Preparación del paquete' end,
        order_row.updated_at);
    end if;

    insert into public.siggil_notifications(order_id, shipment_id, channel, purpose, recipient_masked, status, created_at)
    values (order_row.id, shipment_id, 'email', 'order_update', '•••0000', 'pending', order_row.created_at);

    if payment_state = 'succeeded' then
      insert into public.siggil_financial_transactions(
        kind, direction, category, description, amount_cents, source, order_id, payment_id, source_reference, occurred_at, is_demo, idempotency_key
      ) values (
        'product_sale', 'income', 'Ventes produits', 'Commande ' || order_row.reference,
        product_total - discount_total, 'order', order_row.id, payment_id, order_row.reference, order_row.created_at, true, 'demo:' || sample.demo_key || ':sale-ledger'
      );
      if shipping_total > 0 then
        insert into public.siggil_financial_transactions(
          kind, direction, category, description, amount_cents, source, order_id, occurred_at, is_demo, idempotency_key
        ) values (
          'shipping_income', 'income', 'Frais de livraison facturés', 'Livraison ' || order_row.reference,
          shipping_total, 'order', order_row.id, order_row.created_at, true, 'demo:' || sample.demo_key || ':shipping-ledger'
        );
      end if;
      if discount_total > 0 then
        insert into public.siggil_financial_transactions(
          kind, direction, category, description, amount_cents, source, order_id, occurred_at, is_demo, idempotency_key
        ) values (
          'discount', 'expense', 'Remises commerciales', 'Remise appliquée à ' || order_row.reference,
          discount_total, 'order', order_row.id, order_row.created_at, true, 'demo:' || sample.demo_key || ':discount-ledger'
        );
      end if;
      insert into public.siggil_financial_transactions(
        kind, direction, category, description, amount_cents, source, order_id, payment_id, occurred_at, is_demo, idempotency_key
      ) values (
        'payment_fee', 'expense', 'Frais de paiement estimés', 'Commission indicative ' || order_row.reference,
        greatest(1, round(order_row.total_cents * 0.015)), 'payment', order_row.id, payment_id, order_row.created_at, true, 'demo:' || sample.demo_key || ':fee-ledger'
      );
    end if;

    if sample.demo_key = 'D05' then
      insert into public.siggil_returns(order_id, status, reason, requested_at, due_at, decision)
      values (order_row.id, 'received', 'Taille trop petite', order_row.created_at + interval '2 days', order_row.created_at + interval '16 days', 'Article reçu et contrôlé');
      insert into public.siggil_refunds(payment_id, return_id, amount_cents, reason, status, external_refund_id, idempotency_key, created_at)
      select payment_id, r.id, product_total, 'Retour de la commande ' || order_row.reference, 'succeeded', 'RF' || order_row.reference, 'demo:' || sample.demo_key || ':refund', order_row.created_at + interval '12 days'
      from public.siggil_returns r where r.order_id = order_row.id;
      update public.siggil_product_variants set physical_units = physical_units + sample.quantity, updated_at = now() where id = variant_row.id;
      insert into public.siggil_inventory_movements(variant_id, order_id, movement_type, physical_delta, reason, idempotency_key, created_at)
      values (variant_row.id, order_row.id, 'return', sample.quantity, 'Retour reçu ' || order_row.reference,
        'demo:' || sample.demo_key || ':return', order_row.created_at + interval '13 days');
      insert into public.siggil_financial_transactions(
        kind, direction, category, description, amount_cents, source, order_id, payment_id, occurred_at, is_demo, idempotency_key
      ) values (
        'refund', 'expense', 'Remboursements clients', 'Remboursement ' || order_row.reference,
        product_total, 'refund', order_row.id, payment_id, order_row.created_at + interval '12 days', true, 'demo:' || sample.demo_key || ':refund-ledger'
      );
    end if;
  end loop;
end;
$$;

insert into public.siggil_financial_transactions(kind, direction, category, description, amount_cents, source, occurred_at, is_demo, idempotency_key)
values
  ('inventory_purchase', 'expense', 'Achats de marchandises', 'Réassort des essentiels SIGGIL', 18600, 'inventory', now() - interval '19 days', true, 'demo:purchase-001'),
  ('shipping_cost', 'expense', 'Transport et expédition', 'Étiquettes et collecte transporteur', 2450, 'manual', now() - interval '11 days', true, 'demo:shipping-001'),
  ('atelier_cost', 'expense', 'Production atelier', 'Confection et finitions du drop', 7200, 'atelier', now() - interval '7 days', true, 'demo:atelier-001'),
  ('operating_expense', 'expense', 'Frais de boutique', 'Emballages et consommables', 3150, 'manual', now() - interval '5 days', true, 'demo:ops-001');

commit;
