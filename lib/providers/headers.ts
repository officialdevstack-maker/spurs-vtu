import type { ProviderHeader } from "@/lib/admin/providers";

export function createProviderHeaders(customHeaders: ProviderHeader[]): Headers {
  const headers = new Headers({ Accept: "application/json" });
  for (const { name, value } of customHeaders) headers.set(name, value);
  return headers;
}
