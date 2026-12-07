create table if not exists app_installations (
  installation_id_hash char(64) not null,
  customer_id          text not null references customers(id) on delete cascade,
  app_version          varchar(32) not null,
  os_version           varchar(40) not null,
  registered_at        timestamptz not null default now(),
  last_seen_at         timestamptz not null default now(),
  primary key (installation_id_hash, customer_id)
);

create index if not exists app_installations_customer_idx
  on app_installations (customer_id, last_seen_at desc);
