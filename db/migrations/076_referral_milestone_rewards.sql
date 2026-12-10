create table if not exists referral_milestone_settings (
  id text primary key default 'main' check (id = 'main'),
  enabled boolean not null default false,
  required_referrals integer not null default 5 check (required_referrals between 1 and 100),
  data_size_mb integer not null default 1024 check (data_size_mb between 1 and 1048576),
  repeatable boolean not null default false,
  total_cap integer check (total_cap is null or total_cap > 0),
  updated_at timestamptz not null default now()
);

insert into referral_milestone_settings (id) values ('main')
on conflict (id) do nothing;

create table if not exists referral_milestone_data_overrides (
  network_id text primary key references networks(id) on delete cascade,
  plan_id text not null references data_plans(id) on delete restrict,
  updated_at timestamptz not null default now()
);

create table if not exists referral_milestone_claims (
  id uuid primary key,
  customer_id text not null references customers(id) on delete cascade,
  sequence integer not null check (sequence > 0),
  transaction_id text unique references transactions(id) on delete restrict,
  network_id text references networks(id) on delete restrict,
  plan_id text references data_plans(id) on delete restrict,
  data_size_mb integer not null check (data_size_mb > 0),
  status text not null default 'reserved' check (status in ('reserved', 'pending', 'delivered', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, sequence)
);

create index if not exists referral_milestone_claims_customer_idx
  on referral_milestone_claims (customer_id, sequence desc);
