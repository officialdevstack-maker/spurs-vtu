create table if not exists app_download_reward_settings (
  id            text primary key check (id = 'main'),
  enabled       boolean not null default false,
  claim_cap     integer not null default 1000 check (claim_cap > 0),
  duration_days integer not null default 30 check (duration_days between 1 and 365),
  starts_at     timestamptz,
  updated_at    timestamptz not null default now()
);

insert into app_download_reward_settings (id)
values ('main')
on conflict (id) do nothing;

create table if not exists app_download_reward_installs (
  customer_id text primary key references customers(id) on delete cascade,
  app_id      text not null,
  verified_at timestamptz not null default now()
);

create table if not exists app_download_reward_claims (
  customer_id    text primary key references customers(id) on delete cascade,
  transaction_id text not null unique references transactions(id) on delete restrict,
  network_id     text not null references networks(id) on delete restrict,
  created_at     timestamptz not null default now()
);

create index if not exists app_download_reward_claims_created_idx
  on app_download_reward_claims (created_at desc);
