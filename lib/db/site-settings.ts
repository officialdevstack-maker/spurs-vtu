import "server-only";
import { getPool } from "@/lib/db";
import type { SiteContact, SiteSettings } from "@/lib/admin/site-settings";

export class SiteSettingsRepository {
  constructor(private readonly poolProvider: typeof getPool = getPool) {}

  async getContact(): Promise<SiteContact> {
    const { rows } = await this.poolProvider().query<SiteContact>(
      "select address, email, phone from site_contact_settings where id = 'site'",
    );
    return rows[0] ?? { address: "", email: "", phone: "" };
  }

  async getSettings(): Promise<SiteSettings> {
    const { rows } = await this.poolProvider().query<SiteSettings>(
      `select address, email, phone, funding_bvn <> '' as "fundingBvnConfigured"
       from site_contact_settings where id = 'site'`,
    );
    return rows[0] ?? { address: "", email: "", phone: "", fundingBvnConfigured: false };
  }

  async getFundingBvn(): Promise<string> {
    const { rows } = await this.poolProvider().query<{ funding_bvn: string }>(
      "select funding_bvn from site_contact_settings where id = 'site'",
    );
    return rows[0]?.funding_bvn ?? "";
  }

  async save(
    contact: SiteContact,
    fundingBvn: string,
    clearFundingBvn: boolean,
  ): Promise<void> {
    await this.poolProvider().query(
      `insert into site_contact_settings (id, address, email, phone, funding_bvn)
       values ('site', $1, $2, $3, case when $5 then '' else $4 end)
       on conflict (id) do update
         set address = excluded.address, email = excluded.email, phone = excluded.phone,
             funding_bvn = case
               when $5 then ''
               when $4 <> '' then $4
               else site_contact_settings.funding_bvn
             end,
             updated_at = now()`,
      [contact.address, contact.email, contact.phone, fundingBvn, clearFundingBvn],
    );
  }
}

const siteSettingsRepository = new SiteSettingsRepository();

export async function getSiteContact(): Promise<SiteContact> {
  return siteSettingsRepository.getContact();
}

export async function getSiteSettings(): Promise<SiteSettings> {
  return siteSettingsRepository.getSettings();
}

export async function getFundingBvn(): Promise<string> {
  return siteSettingsRepository.getFundingBvn();
}

export async function saveSiteSettings(
  contact: SiteContact,
  fundingBvn: string,
  clearFundingBvn: boolean,
): Promise<void> {
  return siteSettingsRepository.save(contact, fundingBvn, clearFundingBvn);
}
