alter table public.siggil_products
  add column if not exists public_code text not null default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 5));
create unique index if not exists siggil_products_public_code_uidx on public.siggil_products(public_code);
alter table public.siggil_products drop constraint if exists siggil_products_public_code_check;
alter table public.siggil_products add constraint siggil_products_public_code_check
  check (public_code ~ '^[A-Z0-9]{5}$');

alter table public.siggil_categories
  add column if not exists public_code text not null default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 5));
create unique index if not exists siggil_categories_public_code_uidx on public.siggil_categories(public_code);
alter table public.siggil_categories drop constraint if exists siggil_categories_public_code_check;
alter table public.siggil_categories add constraint siggil_categories_public_code_check
  check (public_code ~ '^[A-Z0-9]{5}$');

alter table public.siggil_collections
  add column if not exists public_code text not null default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 5));
create unique index if not exists siggil_collections_public_code_uidx on public.siggil_collections(public_code);
alter table public.siggil_collections drop constraint if exists siggil_collections_public_code_check;
alter table public.siggil_collections add constraint siggil_collections_public_code_check
  check (public_code ~ '^[A-Z0-9]{5}$');

update public.siggil_products
set public_code = case slug
  when 'hoodie-oversize-gris' then 'HGR01'
  when 'hoodie-zip-siggil-en-la-mente-noir' then 'HZP01'
  when 'pantalon-cargo-oversize-arena' then 'CAR01'
  when 'bonnet-siggil-logo-duo' then 'BON01'
  when 'pull-maille-oversize-gris' then 'PUL01'
  else public_code end;

with numbered as (
  select v.id,
    case p.slug
      when 'hoodie-oversize-gris' then 'HGR'
      when 'hoodie-zip-siggil-en-la-mente-noir' then 'HZP'
      when 'pantalon-cargo-oversize-arena' then 'CAR'
      when 'bonnet-siggil-logo-duo' then 'BON'
      when 'pull-maille-oversize-gris' then 'PUL'
      else 'SGX'
    end || lpad((row_number() over (partition by p.id order by v.sort_order, v.id))::text, 2, '0') as short_sku
  from public.siggil_product_variants v join public.siggil_products p on p.id = v.product_id
)
update public.siggil_product_variants v set sku = n.short_sku
from numbered n where n.id = v.id;

alter table public.siggil_product_variants drop constraint if exists siggil_product_variants_sku_check;
alter table public.siggil_product_variants add constraint siggil_product_variants_sku_check
  check (sku ~ '^[A-Z0-9]{5}$');

with numbered as (
  select id, 'CAT' || lpad(row_number() over (order by sort_order, slug)::text, 2, '0') as code
  from public.siggil_categories
)
update public.siggil_categories c set public_code = n.code
from numbered n where n.id = c.id;
