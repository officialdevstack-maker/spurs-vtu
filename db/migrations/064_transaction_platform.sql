alter table transactions
  add column if not exists platform text not null default 'web'
  check (platform in ('app', 'api', 'bot', 'web'));
