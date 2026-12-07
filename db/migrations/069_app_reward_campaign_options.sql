alter table app_download_reward_settings
  add column if not exists scheduled_starts_at timestamptz,
  add column if not exists scheduled_ends_at timestamptz,
  add column if not exists minimum_purchase numeric(12,2) not null default 0;

alter table app_download_reward_settings
  drop constraint if exists app_download_reward_settings_minimum_purchase_check;
alter table app_download_reward_settings
  add constraint app_download_reward_settings_minimum_purchase_check
  check (minimum_purchase >= 0 and minimum_purchase <= 1000000);

create table if not exists app_download_reward_data_overrides (
  network_id text primary key references networks(id) on delete cascade,
  plan_id text not null references data_plans(id) on delete restrict,
  updated_at timestamptz not null default now()
);
