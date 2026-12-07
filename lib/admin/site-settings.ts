export const SITE_CONTACT_LIMITS = {
  address: 300,
  email: 254,
  phone: 50,
} as const;

export type SiteContact = {
  address: string;
  email: string;
  phone: string;
};

export type SiteSettings = SiteContact & {
  fundingBvnConfigured: boolean;
  minimumAppVersion: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  appDownloadUrl: string;
};

export type SiteSettingsInput = SiteContact & {
  fundingBvn: string;
  clearFundingBvn: boolean;
  minimumAppVersion: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  appDownloadUrl: string;
};
