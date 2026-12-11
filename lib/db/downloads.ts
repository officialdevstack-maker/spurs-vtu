import "server-only";

import { getPool } from "@/lib/db";
import type { DownloadVideo, Release } from "@/lib/downloads";

type ReleaseRow = {
  id: string;
  version: string;
  notes: string;
  file_size: string;
  active: boolean;
  downloads: number;
  created_at: Date;
};

type VideoRow = {
  id: string;
  title: string;
  description: string;
  youtube_id: string;
  sort_order: number;
  active: boolean;
};

const RELEASE_COLUMNS = "id, version, notes, file_size::text, active, downloads, created_at";

function toRelease(row: ReleaseRow): Release {
  return {
    id: row.id,
    version: row.version,
    notes: row.notes,
    fileSize: Number(row.file_size),
    active: row.active,
    downloads: row.downloads,
    createdAt: row.created_at.toISOString(),
  };
}

function toVideo(row: VideoRow): DownloadVideo {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    youtubeId: row.youtube_id,
    sortOrder: row.sort_order,
    active: row.active,
  };
}

export async function listReleases(): Promise<Release[]> {
  const { rows } = await getPool().query<ReleaseRow>(
    `select ${RELEASE_COLUMNS} from app_releases order by created_at desc`,
  );
  return rows.map(toRelease);
}

export async function getLatestRelease(): Promise<Release | null> {
  const { rows } = await getPool().query<ReleaseRow>(
    `select ${RELEASE_COLUMNS} from app_releases where active order by published_at desc, created_at desc limit 1`,
  );
  return rows[0] ? toRelease(rows[0]) : null;
}

export async function getLatestActiveReleaseFile(): Promise<{ id: string; key: string; version: string } | null> {
  const { rows } = await getPool().query<{ id: string; file_key: string; version: string }>(
    `select id, file_key, version from app_releases
     where active order by published_at desc, created_at desc limit 1`,
  );
  return rows[0] ? { id: rows[0].id, key: rows[0].file_key, version: rows[0].version } : null;
}

export async function getActiveReleaseFile(id: string): Promise<{ key: string; version: string } | null> {
  const { rows } = await getPool().query<{ file_key: string; version: string }>(
    "select file_key, version from app_releases where id = $1 and active",
    [id],
  );
  return rows[0] ? { key: rows[0].file_key, version: rows[0].version } : null;
}

export async function createRelease(input: {
  id: string;
  version: string;
  notes: string;
  key: string;
  size: number;
  active: boolean;
}): Promise<void> {
  await getPool().query(
    `insert into app_releases (id, version, notes, file_key, file_size, active)
     values ($1, $2, $3, $4, $5, $6)`,
    [input.id, input.version, input.notes, input.key, input.size, input.active],
  );
}

export async function setReleaseActive(id: string, active: boolean): Promise<boolean> {
  const result = await getPool().query(
    "update app_releases set active = $2, published_at = case when $2 then now() else published_at end where id = $1",
    [id, active],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteRelease(id: string): Promise<string | null> {
  const { rows } = await getPool().query<{ file_key: string }>(
    "delete from app_releases where id = $1 returning file_key",
    [id],
  );
  return rows[0]?.file_key ?? null;
}

export async function countDownload(id: string): Promise<void> {
  await getPool().query("update app_releases set downloads = downloads + 1 where id = $1 and active", [id]);
}

export async function countPublicApkDownload(): Promise<void> {
  await getPool().query(
    "update app_download_stats set downloads = downloads + 1 where id = 'public_apk'",
  );
}

export async function getDownloadTotals(): Promise<{ all: number; active: number }> {
  const { rows } = await getPool().query<{ all_downloads: string; active_downloads: string }>(
    `select
       (
         coalesce((select sum(downloads) from app_releases), 0)
         + coalesce((select downloads from app_download_stats where id = 'public_apk'), 0)
       )::text as all_downloads,
       (
         coalesce((select sum(downloads) from app_releases where active), 0)
         + coalesce((select downloads from app_download_stats where id = 'public_apk'), 0)
       )::text as active_downloads`,
  );
  return {
    all: Number(rows[0].all_downloads),
    active: Number(rows[0].active_downloads),
  };
}

export async function listVideos(onlyActive = false): Promise<DownloadVideo[]> {
  const { rows } = await getPool().query<VideoRow>(
    `select id, title, description, youtube_id, sort_order, active from download_videos
     ${onlyActive ? "where active" : ""} order by sort_order, created_at`,
  );
  return rows.map(toVideo);
}

export async function createVideo(video: { title: string; description: string; youtubeId: string }): Promise<void> {
  await getPool().query(
    `insert into download_videos (title, description, youtube_id, sort_order)
     values ($1, $2, $3, coalesce((select max(sort_order) + 1 from download_videos), 1))`,
    [video.title, video.description, video.youtubeId],
  );
}

export async function setVideoActive(id: string, active: boolean): Promise<boolean> {
  const result = await getPool().query("update download_videos set active = $2 where id = $1", [id, active]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteVideo(id: string): Promise<boolean> {
  const result = await getPool().query("delete from download_videos where id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}
