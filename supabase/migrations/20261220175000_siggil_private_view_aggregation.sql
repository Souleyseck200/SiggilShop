create table if not exists public.siggil_product_view_counts (
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  local_day date not null,
  view_count bigint not null check (view_count > 0),
  primary key (product_id, local_day)
);
alter table public.siggil_product_view_counts enable row level security;
revoke all on public.siggil_product_view_counts from public, anon, authenticated;
grant select on public.siggil_product_view_counts to anon, authenticated;
create policy siggil_product_view_counts_public_read on public.siggil_product_view_counts
for select to anon, authenticated
using (
  local_day >= (now() at time zone 'Europe/Madrid')::date - 6
  and exists (
    select 1 from public.siggil_products p
    where p.id = siggil_product_view_counts.product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now()
  )
  and exists (
    select 1 from public.siggil_public_variants pv
    where pv.product_id = siggil_product_view_counts.product_id and pv.is_active
      and (pv.available_units > 0 or (pv.made_to_order_enabled and pv.production_available > 0))
  )
);

create or replace function siggil_private.sync_product_view_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.siggil_product_view_counts as counts(product_id, local_day, view_count)
  values (new.product_id, new.local_day, 1)
  on conflict (product_id, local_day) do update
    set view_count = counts.view_count + 1;
  return new;
end;
$$;
revoke all on function siggil_private.sync_product_view_count() from public, anon, authenticated;
drop trigger if exists siggil_product_view_count_insert on public.siggil_daily_product_views;
create trigger siggil_product_view_count_insert
after insert on public.siggil_daily_product_views
for each row execute function siggil_private.sync_product_view_count();

insert into public.siggil_product_view_counts(product_id, local_day, view_count)
select product_id, local_day, count(*)::bigint
from public.siggil_daily_product_views
group by product_id, local_day
on conflict (product_id, local_day) do update set view_count = excluded.view_count;

drop policy if exists siggil_product_views_anon_insert on public.siggil_daily_product_views;
create policy siggil_product_views_anon_insert on public.siggil_daily_product_views
for insert to anon
with check (
  local_day = (now() at time zone 'Europe/Madrid')::date
  and length(visitor_hash) = 64
  and visitor_hash ~ '^[0-9a-f]{64}$'
  and exists (
    select 1 from public.siggil_products p
    where p.id = product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now()
  )
);
create policy siggil_product_views_authenticated_insert on public.siggil_daily_product_views
for insert to authenticated
with check (
  local_day = (now() at time zone 'Europe/Madrid')::date
  and length(visitor_hash) = 64
  and visitor_hash ~ '^[0-9a-f]{64}$'
  and exists (
    select 1 from public.siggil_products p
    where p.id = product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now()
  )
);
grant insert (product_id, local_day, visitor_hash) on public.siggil_daily_product_views to anon, authenticated;

create or replace function public.siggil_record_product_view(
  p_product_slug text,
  p_visitor_hash text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_product_id uuid;
begin
  if p_product_slug is null or length(p_product_slug) > 160
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_view_event';
  end if;
  select p.id into target_product_id
  from public.siggil_products p
  where p.slug = p_product_slug
    and p.status = 'published'
    and p.published_at is not null
    and p.published_at <= now()
  limit 1;
  if target_product_id is null then return; end if;
  insert into public.siggil_daily_product_views(product_id, local_day, visitor_hash)
  values (target_product_id, (now() at time zone 'Europe/Madrid')::date, p_visitor_hash)
  on conflict (product_id, local_day, visitor_hash) do nothing;
end;
$$;
revoke all on function public.siggil_record_product_view(text, text) from public;
grant execute on function public.siggil_record_product_view(text, text) to anon, authenticated;

create or replace function public.siggil_public_popular_products(p_limit integer default 12)
returns table(product_slug text, view_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.slug, sum(c.view_count)::bigint
  from public.siggil_product_view_counts c
  join public.siggil_products p on p.id = c.product_id
  where c.local_day >= (now() at time zone 'Europe/Madrid')::date - 6
    and c.local_day <= (now() at time zone 'Europe/Madrid')::date
    and p.status = 'published'
    and p.published_at is not null
    and p.published_at <= now()
  group by p.slug
  order by sum(c.view_count) desc, p.slug asc
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;
revoke all on function public.siggil_public_popular_products(integer) from public;
grant execute on function public.siggil_public_popular_products(integer) to anon, authenticated;
