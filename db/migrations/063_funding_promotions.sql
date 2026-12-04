create table funding_promotions (
  id text primary key,
  name text not null,
  mode text not null check (mode in ('code', 'automatic')),
  code text,
  reward_type text not null check (reward_type in ('fixed', 'percent')),
  reward_value numeric(12,2) not null check (reward_value > 0),
  min_deposit_kobo bigint not null default 0 check (min_deposit_kobo >= 0),
  max_reward_kobo bigint check (max_reward_kobo is null or max_reward_kobo > 0),
  total_limit int check (total_limit is null or total_limit > 0),
  per_customer_limit int not null default 1 check (per_customer_limit > 0),
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((mode = 'code' and code is not null) or (mode = 'automatic' and code is null)),
  check (reward_type <> 'percent' or reward_value <= 100),
  check (starts_at is null or expires_at is null or expires_at > starts_at)
);
create unique index funding_promotions_code_idx on funding_promotions (upper(code)) where code is not null;
create index funding_promotions_live_idx on funding_promotions (mode, active, starts_at, expires_at);

create table funding_promo_settings (
  id text primary key check (id = 'site'),
  stacking_mode text not null default 'exclusive' check (stacking_mode in ('exclusive', 'stack')),
  updated_at timestamptz not null default now()
);
insert into funding_promo_settings (id, stacking_mode) values ('site', 'exclusive')
on conflict (id) do nothing;

create table funding_promo_activations (
  customer_id text primary key references customers(id) on delete cascade,
  promo_id text not null references funding_promotions(id) on delete cascade,
  activated_at timestamptz not null default now()
);
create index funding_promo_activations_promo_idx on funding_promo_activations (promo_id, activated_at);

create table funding_promo_redemptions (
  payment_reference text not null,
  promo_id text not null references funding_promotions(id) on delete restrict,
  customer_id text not null references customers(id) on delete cascade,
  basis_kobo bigint not null check (basis_kobo > 0),
  reward_kobo bigint not null check (reward_kobo > 0),
  created_at timestamptz not null default now(),
  primary key (payment_reference, promo_id)
);
create index funding_promo_redemptions_promo_idx on funding_promo_redemptions (promo_id, created_at desc);
create index funding_promo_redemptions_customer_idx on funding_promo_redemptions (customer_id, promo_id, created_at desc);
