create table if not exists referral_milestone_data_overrides (
  network_id text primary key references networks(id) on delete cascade,
  plan_id text not null references data_plans(id) on delete restrict,
  updated_at timestamptz not null default now()
);
