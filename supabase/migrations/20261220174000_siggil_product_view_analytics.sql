create or replace function public.siggil_record_product_view(
  p_product_slug text,
  p_visitor_hash text
)
returns void
language plpgsql
security definer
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

  if target_product_id is null then
    return;
  end if;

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
security definer
set search_path = ''
as $$
  select p.slug, count(*)::bigint
  from public.siggil_daily_product_views v
  join public.siggil_products p on p.id = v.product_id
  where v.local_day >= (now() at time zone 'Europe/Madrid')::date - 6
    and v.local_day <= (now() at time zone 'Europe/Madrid')::date
    and p.status = 'published'
    and p.published_at is not null
    and p.published_at <= now()
    and exists (
      select 1 from public.siggil_public_variants pv
      where pv.product_id = p.id and pv.is_active
        and (pv.available_units > 0 or (pv.made_to_order_enabled and pv.production_available > 0))
    )
  group by p.slug
  order by count(*) desc, p.slug asc
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;
revoke all on function public.siggil_public_popular_products(integer) from public;
grant execute on function public.siggil_public_popular_products(integer) to anon, authenticated;
