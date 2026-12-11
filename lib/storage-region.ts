export function backblazeRegionFromEndpoint(endpoint: string): string | null {
  const { hostname } = new URL(endpoint);
  return /(?:^|\.)s3\.([a-z0-9-]+)\.backblazeb2\.com$/i.exec(hostname)?.[1] ?? null;
}
