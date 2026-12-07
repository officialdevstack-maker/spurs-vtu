export type Release = {
  id: string;
  version: string;
  notes: string;
  fileSize: number;
  active: boolean;
  downloads: number;
  createdAt: string;
};

export type DownloadVideo = {
  id: string;
  title: string;
  description: string;
  youtubeId: string;
  sortOrder: number;
  active: boolean;
};

export const MAX_APK_BYTES = 200 * 1024 * 1024;
export const APK_MIME = "application/vnd.android.package-archive";

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function nextAppReleaseVersion(latestVersion: string | null): string {
  if (!latestVersion) return "1.0.01";
  const match = latestVersion.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return "";
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]) + 1;
  return `${major}.${minor}.${String(patch).padStart(2, "0")}`;
}

export function extractYoutubeId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;

    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null;
    }

    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
