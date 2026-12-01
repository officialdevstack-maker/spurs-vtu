do $$
begin
  if exists (
    select 1
    from (
      select lower(btrim(bank_name)) as bank_name, account_number
      from flutterwave_virtual_accounts
      where status = 'active' and bank_name is not null and account_number is not null
      union all
      select lower(btrim(bank_name)) as bank_name, account_number
      from paymentpoint_virtual_accounts
      where status = 'active' and bank_name is not null and account_number is not null
    ) accounts
    group by bank_name, account_number
    having count(*) > 1
  ) then
    raise exception 'Duplicate active bank/account pairs exist across providers; resolve them before migrating.';
  end if;
end;
$$;

create table if not exists funding_account_registry (
  provider text not null check (provider in ('flutterwave', 'paymentpoint')),
  customer_id text not null references customers(id) on delete restrict,
  bank_name text not null,
  account_number text not null,
  created_at timestamptz not null default now(),
  primary key (provider, customer_id),
  unique (bank_name, account_number)
);

insert into funding_account_registry (provider, customer_id, bank_name, account_number)
select 'flutterwave', customer_id, lower(btrim(bank_name)), account_number
from flutterwave_virtual_accounts
where status = 'active' and bank_name is not null and account_number is not null
union all
select 'paymentpoint', customer_id, lower(btrim(bank_name)), account_number
from paymentpoint_virtual_accounts
where status = 'active' and bank_name is not null and account_number is not null;
