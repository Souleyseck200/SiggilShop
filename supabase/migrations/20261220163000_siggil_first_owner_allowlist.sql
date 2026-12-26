insert into siggil_private.bootstrap_owner_allowlist(singleton, email)
values (true, 'replace-with-owner-email@example.com')
on conflict (singleton) do update
set email = excluded.email;
