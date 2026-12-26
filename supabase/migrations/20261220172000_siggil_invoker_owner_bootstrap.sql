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
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from siggil_private.bootstrap_owner_allowlist a
      where lower(a.email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    )
    and not exists (select 1 from public.siggil_admin_memberships);
end;
$$;
revoke all on function siggil_private.first_owner_bootstrap_allowed() from public, anon;
grant execute on function siggil_private.first_owner_bootstrap_allowed() to authenticated;

drop policy siggil_membership_owner_insert on public.siggil_admin_memberships;
create policy siggil_membership_insert on public.siggil_admin_memberships
for insert to authenticated
with check (
  (
    siggil_private.has_admin_role(array['owner'])
  )
  or (
    user_id = (select auth.uid())
    and role = 'owner'
    and is_active
    and siggil_private.first_owner_bootstrap_allowed()
  )
);

create or replace function public.siggil_bootstrap_owner()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required';
  end if;
  insert into public.siggil_admin_memberships(user_id, role, is_active, created_by)
  values ((select auth.uid()), 'owner', true, (select auth.uid()));
  return true;
end;
$$;
revoke all on function public.siggil_bootstrap_owner() from public, anon;
grant execute on function public.siggil_bootstrap_owner() to authenticated;
