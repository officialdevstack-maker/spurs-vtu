create table if not exists app_download_stats (
  id text primary key check (id = 'public_apk'),
  downloads integer not null default 0 check (downloads >= 0)
);

insert into app_download_stats (id)
values ('public_apk')
on conflict (id) do nothing;
