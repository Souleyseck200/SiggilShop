create or replace function public.siggil_expire_checkout_reservations()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  reservation record;
  expired_count integer := 0;
begin
  if auth.role() <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  for reservation in
    select r.id, r.order_line_id, r.variant_id, r.quantity, l.order_id, l.supply_mode
    from public.siggil_stock_reservations r
    join public.siggil_order_lines l on l.id = r.order_line_id
    join public.siggil_orders o on o.id = l.order_id
    where r.state = 'held' and r.expires_at <= now() and o.status = 'awaiting_payment'
    order by r.expires_at, r.id
    for update of r
  loop
    if reservation.supply_mode = 'stock' then
      update public.siggil_product_variants
      set reserved_units = greatest(0, reserved_units - reservation.quantity), updated_at = now()
      where id = reservation.variant_id;
      insert into public.siggil_inventory_movements(
        variant_id, order_id, movement_type, reserved_delta, reason, idempotency_key
      ) values (
        reservation.variant_id, reservation.order_id, 'reservation', -reservation.quantity,
        'Réservation de paiement expirée', 'expire:' || reservation.id::text
      ) on conflict (idempotency_key) do nothing;
    else
      update public.siggil_product_variants
      set production_reserved = greatest(0, production_reserved - reservation.quantity), updated_at = now()
      where id = reservation.variant_id;
    end if;
    update public.siggil_stock_reservations set state = 'expired' where id = reservation.id;
    update public.siggil_orders set status = 'cancelled', updated_at = now()
    where id = reservation.order_id and status = 'awaiting_payment';
    update public.siggil_payments set status = 'cancelled', updated_at = now()
    where order_id = reservation.order_id and status = 'pending';
    expired_count := expired_count + 1;
  end loop;
  return expired_count;
end;
$$;
revoke all on function public.siggil_expire_checkout_reservations() from public, anon, authenticated;
grant execute on function public.siggil_expire_checkout_reservations() to service_role;
