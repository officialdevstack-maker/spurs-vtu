alter table site_contact_settings
  add column if not exists funding_bvn text not null default ''
  check (funding_bvn = '' or funding_bvn ~ '^[0-9]{11}$');
