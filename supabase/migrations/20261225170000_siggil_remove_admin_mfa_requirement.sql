create or replace function siggil_private.first_owner_bootstrap_allowed()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('siggil:first-owner-bootstrap'));
  return (select auth.uid()) is not null
    and exists (
      select 1 from siggil_private.bootstrap_owner_allowlist a
      where lower(a.email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    )
    and not exists (select 1 from public.siggil_admin_memberships);
end;
$$;
revoke all on function siggil_private.first_owner_bootstrap_allowed() from public, anon;
grant execute on function siggil_private.first_owner_bootstrap_allowed() to authenticated;

create or replace function siggil_private.has_admin_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.siggil_admin_memberships m
    where m.user_id = (select auth.uid())
      and m.is_active
      and m.role = any (allowed_roles)
  );
$$;
revoke all on function siggil_private.has_admin_role(text[]) from public, anon;
grant execute on function siggil_private.has_admin_role(text[]) to authenticated;

delete from auth.mfa_factors f
where f.user_id in (
  select m.user_id
  from public.siggil_admin_memberships m
  where m.role = 'owner'
);
