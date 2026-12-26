create table if not exists siggil_private.bootstrap_owner_allowlist (
  singleton boolean primary key default true check (singleton),
  email text not null unique check (length(trim(email)) between 3 and 320),
  created_at timestamptz not null default now()
);
revoke all on table siggil_private.bootstrap_owner_allowlist from public, anon, authenticated;
grant all on table siggil_private.bootstrap_owner_allowlist to service_role;

create or replace function public.siggil_bootstrap_owner()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected_email text;
  caller_email text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required';
  end if;
  if (select auth.jwt() ->> 'aal') <> 'aal2' then
    raise exception 'mfa_required';
  end if;
  select lower(email) into expected_email
    from siggil_private.bootstrap_owner_allowlist
    where singleton = true;
  caller_email := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  if expected_email is null or caller_email <> expected_email then
    raise exception 'owner_not_allowlisted';
  end if;
  if exists (select 1 from public.siggil_admin_memberships) then
    raise exception 'owner_already_bootstrapped';
  end if;
  insert into public.siggil_admin_memberships(user_id, role, is_active, created_by)
  values ((select auth.uid()), 'owner', true, (select auth.uid()));
  delete from siggil_private.bootstrap_owner_allowlist where singleton = true;
  return true;
end;
$$;
revoke all on function public.siggil_bootstrap_owner() from public, anon;
grant execute on function public.siggil_bootstrap_owner() to authenticated;
