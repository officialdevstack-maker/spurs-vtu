create index if not exists customers_status_last_seen_at_idx
  on customers (status, last_seen_at desc);
