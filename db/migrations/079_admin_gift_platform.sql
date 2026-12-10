alter table transactions
  drop constraint if exists transactions_platform_check;

alter table transactions
  add constraint transactions_platform_check
  check (platform in ('app', 'api', 'bot', 'web', 'admin'));
