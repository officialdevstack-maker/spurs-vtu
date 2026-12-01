import "server-only";
import { getPool } from "@/lib/db";
import type { SiteContact } from "@/lib/admin/site-settings";

export async function getSiteContact(): Promise<SiteContact> {
  const { rows } = await getPool().query<SiteContact>(
    "select address, email, phone from site_contact_settings where id = 'site'",
  );
  return rows[0] ?? { address: "", email: "", phone: "" };
}

export async function saveSiteContact(contact: SiteContact): Promise<void> {
  await getPool().query(
    `insert into site_contact_settings (id, address, email, phone)
     values ('site', $1, $2, $3)
     on conflict (id) do update
       set address = excluded.address, email = excluded.email, phone = excluded.phone,
           updated_at = now()`,
    [contact.address, contact.email, contact.phone],
  );
}
