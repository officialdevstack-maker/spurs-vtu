alter table broadcasts add column if not exists scheduled_at timestamptz;

alter table broadcasts drop constraint if exists broadcasts_status_check;
alter table broadcasts add constraint broadcasts_status_check
  check (status in ('sending', 'scheduled', 'sent', 'failed')
    and (status <> 'scheduled' or scheduled_at is not null));

create index if not exists broadcasts_scheduled_idx
  on broadcasts (scheduled_at)
  where status = 'scheduled';
