create or replace function siggil_private.next_order_reference()
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
    exit when not exists (select 1 from public.siggil_orders o where o.reference = candidate);
  end loop;
  return candidate;
end;
$$;
revoke all on function siggil_private.next_order_reference() from public;
grant execute on function siggil_private.next_order_reference() to anon, authenticated, service_role;
