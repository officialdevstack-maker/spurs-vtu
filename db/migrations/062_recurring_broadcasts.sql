create table broadcast_series (
  id text primary key,
  interval_count int not null check (interval_count between 1 and 365),
  interval_unit text not null check (interval_unit in ('days', 'weeks', 'months')),
  anchor_day smallint not null check (anchor_day between 1 and 31),
  time_zone text not null,
  ends_at timestamptz,
  max_occurrences int check (max_occurrences is null or max_occurrences between 2 and 1000),
  occurrence_count int not null default 1 check (occurrence_count >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at is null or max_occurrences is null)
);

alter table broadcasts add column series_id text references broadcast_series(id) on delete set null;
alter table broadcasts add column occurrence_number int not null default 1;

alter table broadcasts drop constraint if exists broadcasts_status_check;
alter table broadcasts add constraint broadcasts_status_check
  check (status in ('sending', 'scheduled', 'sent', 'failed', 'cancelled')
    and (status <> 'scheduled' or scheduled_at is not null));

create index broadcasts_series_idx on broadcasts (series_id, created_at desc);
create index broadcasts_active_series_idx on broadcast_series (active, id) where active;
