import "server-only";
import { getPool } from "@/lib/db";
import { ONLINE_WINDOW_MINUTES, type OnlineSnapshot } from "@/lib/admin/online-users";

type OnlineRow = {
  id: string;
  name: string | null;
  username: string | null;
  last_seen_at: Date;
  total: string;
};

export async function getOnlineSnapshot(limit = 8): Promise<OnlineSnapshot> {
  const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 100));
  const { rows } = await getPool().query<OnlineRow>(
    `select id, name, username, last_seen_at, count(*) over () as total
       from customers
      where status = 'active'
        and last_seen_at > now() - make_interval(mins => $1)
      order by last_seen_at desc
      limit $2`,
    [ONLINE_WINDOW_MINUTES, safeLimit],
  );

  return {
    count: rows.length ? Number(rows[0].total) : 0,
    windowMinutes: ONLINE_WINDOW_MINUTES,
    users: rows.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      lastSeenAt: row.last_seen_at.toISOString(),
    })),
  };
}
