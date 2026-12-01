create table if not exists app_releases (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  notes text not null default '',
  file_key text not null,
  file_size bigint not null check (file_size > 0),
  active boolean not null default false,
  published_at timestamptz not null default now(),
  downloads integer not null default 0 check (downloads >= 0),
  created_at timestamptz not null default now()
);

create index if not exists app_releases_active_idx on app_releases (active, published_at desc, created_at desc);

create table if not exists download_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  youtube_id text not null,
  sort_order integer not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
