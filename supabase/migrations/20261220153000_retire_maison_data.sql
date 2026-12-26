-- Explicitly approved Maison retirement, limited to the 13 inventoried tables,
-- five inventoried Auth user IDs, one scheduled job, and one Vault secret.
-- The public schema, Supabase system schemas, migration history, and SIGGIL
-- tables remain in place.
select cron.unschedule(1);

drop table public.admin_audit;
drop table public.budgets;
drop table public.cash_movements;
drop table public.consumption_cycles;
drop table public.stock_counts;
drop table public.stock_rules;
drop table public.stock_balances;
drop table public.stock_movements;
drop table public.portfolio_inquiries;
drop table public.portfolio_intake_limits;
drop table public.portfolio_worker_config;
drop table public.profiles;
drop table public.products;

delete from auth.users
where id in (
  '556296ea-7d46-4d57-b2b7-2d220dac2eb0',
  '3a52c45f-906f-4a9e-b66d-b95a3e4724ea',
  'a579f1ec-cdc1-4f13-b753-b8d9ddc484e0',
  '51fbb59b-d08d-44f0-961d-50c779e8445d',
  '6b09c8e9-475e-42c4-8f80-ca3c5297d128'
);

delete from vault.secrets
where id = '1d963e8a-5df2-41f7-b679-b10d1fcc304e'
  and name = 'portfolio_mail_retry_token';
