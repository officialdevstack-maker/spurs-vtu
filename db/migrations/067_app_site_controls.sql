alter table site_contact_settings
  add column if not exists minimum_app_version text not null default '',
  add column if not exists maintenance_enabled boolean not null default false,
  add column if not exists maintenance_message text not null default '',
  add column if not exists app_download_url text not null default '';
