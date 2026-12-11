alter table provider_endpoints drop constraint if exists provider_endpoints_service_check;
alter table provider_endpoints
  add constraint provider_endpoints_service_check
  check (service in (
    'airtime', 'data', 'cable', 'cable_verify', 'cable_plans', 'electricity',
    'electricity_verify', 'exam', 'balance', 'auth', 'status', 'networks',
    'data_plans', 'sms'
  ));

alter table transactions drop constraint if exists transactions_service_check;
alter table transactions
  add constraint transactions_service_check
  check (service in ('airtime', 'data', 'cable', 'electricity', 'sms', 'wallet'));

alter table purchase_templates drop constraint if exists purchase_templates_service_check;
alter table purchase_templates
  add constraint purchase_templates_service_check
  check (service in ('airtime', 'data', 'cable', 'electricity', 'sms'));

alter table cashback_rules drop constraint if exists cashback_rules_service_check;
alter table cashback_rules
  add constraint cashback_rules_service_check
  check (service in ('airtime', 'data', 'cable', 'electricity', 'sms'));

insert into cashback_rules (service, enabled, percent, min_spend, monthly_cap)
values ('sms', false, 0, 0, null)
on conflict (service) do nothing;

create table if not exists sms_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  max_recipients integer not null default 100 check (max_recipients between 1 and 1000),
  sender_id text not null default 'SpurVTU' check (sender_id ~ '^[A-Za-z0-9]{3,11}$'),
  termii_api_key_enc text,
  updated_at timestamptz not null default now()
);

insert into sms_settings (id) values (true) on conflict do nothing;
