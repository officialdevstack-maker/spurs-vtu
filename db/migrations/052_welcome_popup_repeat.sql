alter table welcome_popup
  add column if not exists show_repeatedly boolean not null default false;
