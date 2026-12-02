create table if not exists promotion_events (
  id           text primary key,
  name         text not null,
  description  text not null default '',
  kind         text not null check (kind in ('percent', 'fixed')),
  value        numeric(12,2) not null check (value > 0),
  max_discount numeric(12,2) check (max_discount is null or max_discount > 0),
  audience     text not null default 'all' check (audience in ('all', 'new', 'returning')),
  services     text[] not null default '{}',
  starts_at    timestamptz,
  expires_at   timestamptz,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  check (kind = 'fixed' or value <= 100),
  check (starts_at is null or expires_at is null or expires_at > starts_at)
);
create index if not exists promotion_events_live_idx on promotion_events (active, starts_at, expires_at);

create table if not exists promotion_event_redemptions (
  transaction_id text primary key references transactions(id) on delete cascade,
  event_id       text not null references promotion_events(id) on delete restrict,
  customer_id    text not null references customers(id) on delete cascade,
  discount       numeric(12,2) not null check (discount > 0),
  created_at     timestamptz not null default now()
);
create index if not exists promotion_event_redemptions_event_idx on promotion_event_redemptions (event_id);
