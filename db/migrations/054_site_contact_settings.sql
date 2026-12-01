create table if not exists site_contact_settings (
  id text primary key default 'site' check (id = 'site'),
  address text not null default '',
  email text not null default '',
  phone text not null default '',
  updated_at timestamptz not null default now()
);

insert into site_contact_settings (id) values ('site') on conflict do nothing;
