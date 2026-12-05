create table if not exists activity_events (
  id          text primary key,
  category    text not null check (category in ('customer', 'api', 'system')),
  customer_id text references customers(id) on delete set null,
  event       text not null,
  summary     text not null,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists activity_events_created_idx
  on activity_events (created_at desc, id);
create index if not exists activity_events_customer_idx
  on activity_events (customer_id, created_at desc);
