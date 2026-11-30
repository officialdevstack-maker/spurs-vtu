alter table provider_endpoints
  add column if not exists headers jsonb not null default '[]'::jsonb;
