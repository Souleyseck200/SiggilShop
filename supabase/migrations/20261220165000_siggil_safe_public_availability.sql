drop view public.siggil_public_variants;

create table public.siggil_public_variants (
  id uuid primary key references public.siggil_product_variants(id) on delete cascade,
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  sku text not null,
  color_es text not null,
  color_fr text not null default '',
  color_hex text not null,
  size_code text not null,
  available_units integer not null check (available_units >= 0),
  low_stock_threshold integer not null check (low_stock_threshold >= 0),
  made_to_order_enabled boolean not null,
  production_days integer not null check (production_days between 0 and 90),
  production_available integer not null check (production_available >= 0),
  is_active boolean not null,
  sort_order integer not null
);
alter table public.siggil_public_variants enable row level security;
create policy siggil_public_availability_read on public.siggil_public_variants
for select to anon, authenticated
using (is_active and exists (
  select 1 from public.siggil_products p
  where p.id = product_id and p.status = 'published'
    and p.published_at is not null and p.published_at <= now()
));
grant select on public.siggil_public_variants to anon, authenticated;
grant select, insert, update, delete on public.siggil_public_variants to service_role;

create or replace function siggil_private.sync_public_variant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.siggil_public_variants where id = old.id;
    return old;
  end if;
  insert into public.siggil_public_variants(
    id, product_id, sku, color_es, color_fr, color_hex, size_code,
    available_units, low_stock_threshold, made_to_order_enabled,
    production_days, production_available, is_active, sort_order
  ) values (
    new.id, new.product_id, new.sku, new.color_es, new.color_fr, new.color_hex, new.size_code,
    greatest(new.physical_units - new.quarantined_units - new.reserved_units - new.allocated_units, 0),
    new.low_stock_threshold, new.made_to_order_enabled, new.production_days,
    greatest(new.production_quota - new.production_reserved, 0), new.is_active, new.sort_order
  )
  on conflict (id) do update set
    product_id = excluded.product_id,
    sku = excluded.sku,
    color_es = excluded.color_es,
    color_fr = excluded.color_fr,
    color_hex = excluded.color_hex,
    size_code = excluded.size_code,
    available_units = excluded.available_units,
    low_stock_threshold = excluded.low_stock_threshold,
    made_to_order_enabled = excluded.made_to_order_enabled,
    production_days = excluded.production_days,
    production_available = excluded.production_available,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order;
  return new;
end;
$$;
revoke all on function siggil_private.sync_public_variant() from public, anon, authenticated;
grant execute on function siggil_private.sync_public_variant() to service_role;
drop trigger if exists siggil_sync_public_variant on public.siggil_product_variants;
create trigger siggil_sync_public_variant
after insert or update or delete on public.siggil_product_variants
for each row execute function siggil_private.sync_public_variant();

insert into public.siggil_public_variants(
  id, product_id, sku, color_es, color_fr, color_hex, size_code,
  available_units, low_stock_threshold, made_to_order_enabled,
  production_days, production_available, is_active, sort_order
)
select
  v.id, v.product_id, v.sku, v.color_es, v.color_fr, v.color_hex, v.size_code,
  greatest(v.physical_units - v.quarantined_units - v.reserved_units - v.allocated_units, 0),
  v.low_stock_threshold, v.made_to_order_enabled, v.production_days,
  greatest(v.production_quota - v.production_reserved, 0), v.is_active, v.sort_order
from public.siggil_product_variants v
on conflict (id) do update set
  available_units = excluded.available_units,
  production_available = excluded.production_available,
  is_active = excluded.is_active;
