import "server-only";
import { getPool } from "@/lib/db";

export type GiftPlan = {
  id: string;
  networkName: string;
  label: string;
  cost: number;
};

export async function listGiftPlans(): Promise<GiftPlan[]> {
  const { rows } = await getPool().query<{
    id: string;
    network_name: string;
    size: string;
    validity: string;
    type_label: string;
    cost: string;
  }>(
    `select p.id, n.name as network_name, p.size, p.validity, dt.label as type_label, p.cost::text
       from data_plans p
       join networks n on n.id=p.network_id and n.enabled
       join network_data_types nt on nt.network_id=p.network_id and nt.type_id=p.type_id and nt.enabled
       join data_types dt on dt.id=p.type_id and dt.service='data'
      where p.active
      order by n.name,
               case when p.unit='gb' then p.volume*1024 else p.volume end,
               p.cost`,
  );
  return rows.map((row) => ({
    id: row.id,
    networkName: row.network_name,
    label: `${row.size} · ${row.validity} · ${row.type_label}`,
    cost: Number(row.cost),
  }));
}
