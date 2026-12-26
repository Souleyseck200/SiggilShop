create or replace function public.siggil_admin_complete_production(
  p_production_order_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.siggil_production_orders%rowtype;
  movement_id uuid;
  updated_variant public.siggil_product_variants%rowtype;
begin
  if not public.siggil_private.has_admin_role(array['owner', 'operations']) then
    raise exception 'admin_role_required' using errcode = '42501';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 16 or length(p_idempotency_key) > 120 then
    raise exception 'invalid_idempotency_key' using errcode = '22023';
  end if;

  select * into job
  from public.siggil_production_orders
  where id = p_production_order_id
  for update;
  if not found then
    raise exception 'production_order_missing' using errcode = 'P0002';
  end if;
  if job.status = 'ready' then
    return jsonb_build_object('replayed', true, 'production_order_id', job.id, 'status', job.status);
  end if;
  if job.status = 'cancelled' then
    raise exception 'production_order_cancelled' using errcode = '23514';
  end if;

  insert into public.siggil_inventory_movements(
    variant_id, order_id, actor_id, movement_type, physical_delta, reason, idempotency_key
  )
  select job.variant_id, line.order_id, auth.uid(), 'receipt', job.quantity,
         'Production atelier réceptionnée', p_idempotency_key
  from public.siggil_order_lines as line
  where line.id = job.order_line_id
  on conflict (idempotency_key) do nothing
  returning id into movement_id;
  if movement_id is null then
    return jsonb_build_object('replayed', true, 'production_order_id', job.id, 'status', job.status);
  end if;

  update public.siggil_product_variants
  set physical_units = physical_units + job.quantity,
      production_reserved = greatest(0, production_reserved - job.quantity),
      updated_at = now()
  where id = job.variant_id
  returning * into updated_variant;
  if not found then
    raise exception 'production_variant_missing' using errcode = 'P0002';
  end if;

  update public.siggil_production_orders
  set status = 'ready', received_at = now(), updated_at = now()
  where id = job.id;

  insert into public.siggil_audit_log(actor_id, entity, entity_id, action, reason, metadata)
  values (auth.uid(), 'production_order', job.id, 'production_received', 'Production atelier réceptionnée',
    jsonb_build_object('quantity', job.quantity, 'variant_id', job.variant_id, 'movement_id', movement_id));

  return jsonb_build_object(
    'replayed', false,
    'production_order_id', job.id,
    'status', 'ready',
    'physical_units', updated_variant.physical_units,
    'production_reserved', updated_variant.production_reserved,
    'movement_id', movement_id
  );
end;
$$;

revoke all on function public.siggil_admin_complete_production(uuid, text) from public, anon;
grant execute on function public.siggil_admin_complete_production(uuid, text) to authenticated;
