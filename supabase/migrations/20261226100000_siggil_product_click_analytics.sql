create table if not exists public.siggil_daily_product_clicks (
  product_id uuid not null references public.siggil_products(id) on delete cascade,
  local_day date not null,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (product_id, local_day, visitor_hash)
);

create index if not exists siggil_daily_product_clicks_day_idx
  on public.siggil_daily_product_clicks(local_day desc, product_id);

alter table public.siggil_daily_product_clicks enable row level security;
revoke all on public.siggil_daily_product_clicks from public, anon, authenticated;
grant insert (product_id, local_day, visitor_hash) on public.siggil_daily_product_clicks to anon, authenticated;
grant select on public.siggil_daily_product_clicks to authenticated;

drop policy if exists siggil_product_clicks_insert on public.siggil_daily_product_clicks;
create policy siggil_product_clicks_insert on public.siggil_daily_product_clicks
for insert to anon, authenticated
with check (
  local_day = (now() at time zone 'Europe/Madrid')::date
  and visitor_hash ~ '^[0-9a-f]{64}$'
  and exists (
    select 1 from public.siggil_products p
    where p.id = product_id and p.status = 'published'
      and p.published_at is not null and p.published_at <= now()
  )
);

drop policy if exists siggil_product_clicks_admin_read on public.siggil_daily_product_clicks;
create policy siggil_product_clicks_admin_read on public.siggil_daily_product_clicks
for select to authenticated
using (siggil_private.has_admin_role(array['owner','catalog','finance']));

create or replace function public.siggil_record_product_click(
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
    raise exception 'invalid_product_click';
  end if;

  select p.id into target_product_id
  from public.siggil_products p
  where p.slug = p_product_slug
    and p.status = 'published'
    and p.published_at is not null
    and p.published_at <= now()
  limit 1;

  if target_product_id is null then return; end if;

  insert into public.siggil_daily_product_clicks(product_id, local_day, visitor_hash)
  values (target_product_id, (now() at time zone 'Europe/Madrid')::date, p_visitor_hash)
  on conflict (product_id, local_day, visitor_hash) do nothing;
end;
$$;

revoke all on function public.siggil_record_product_click(text, text) from public;
grant execute on function public.siggil_record_product_click(text, text) to anon, authenticated;
