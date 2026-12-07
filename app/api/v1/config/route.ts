import { apiOk } from "@/lib/api/response";
import { getSiteSettings } from "@/lib/db/site-settings";

export async function GET() {
  const settings = await getSiteSettings();
  return apiOk({
    minimumVersion: settings.minimumAppVersion || process.env.MINIMUM_APP_VERSION || null,
    maintenance: settings.maintenanceEnabled,
    maintenanceMessage: settings.maintenanceMessage || process.env.MAINTENANCE_MESSAGE || null,
    appDownloadUrl: settings.appDownloadUrl || null,
  });
}
