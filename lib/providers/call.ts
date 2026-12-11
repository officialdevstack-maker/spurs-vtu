import "server-only";
import { getProviderForCall } from "@/lib/db/providers";
import type { ProviderService, ResponseMap } from "@/lib/admin/providers";
import { fill, type Vars } from "@/lib/providers/fill";
import { createProviderHeaders } from "@/lib/providers/headers";
import { getLoginToken } from "@/lib/providers/login";

export class NotSentError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "NotSentError";
  }
}

export type ProviderResponse = { ok: boolean; status: number; data: unknown; map?: ResponseMap };

type Prepared = {
  url: URL;
  method: "GET" | "POST";
  headers: Headers;
  body?: string;
  timeoutMs: number;
  login: boolean;
  secretParam?: string;
  map: ResponseMap;
};

function providerCode(value: string): string | number {
  const numeric = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(numeric) ? numeric : value;
}

export class ProviderRequestPreparer {
  constructor(
    private readonly providerLoader: typeof getProviderForCall = getProviderForCall,
    private readonly tokenLoader: typeof getLoginToken = getLoginToken,
  ) {}

  async prepare(
    providerId: string,
    service: ProviderService,
    vars: Vars,
    freshToken: boolean,
  ): Promise<Prepared> {
    try {
      const provider = await this.providerLoader(providerId, service);
      if (!provider) throw new Error("Provider is off or has no active endpoint for this service.");

      const resolvedVars: Vars = { ...vars };
      const networkId =
        typeof resolvedVars.network === "string" || typeof resolvedVars.network === "number"
          ? String(resolvedVars.network)
          : undefined;
      if (networkId && provider.networkCodes[networkId] !== undefined) {
        resolvedVars.network = providerCode(provider.networkCodes[networkId]);
      }
      const operatorId =
        typeof resolvedVars.operator === "string" ? resolvedVars.operator : undefined;
      if (operatorId && provider.cableCodes[operatorId] !== undefined) {
        resolvedVars.operator = providerCode(provider.cableCodes[operatorId]);
      }
      if (
        (service === "data" || service === "cable") &&
        typeof resolvedVars.plan === "string"
      ) {
        resolvedVars.plan = providerCode(resolvedVars.plan);
      }

      const url = new URL(`${provider.baseUrl}${fill(provider.path, resolvedVars, "path")}`);
      const headers = createProviderHeaders(provider.headers);
      if (provider.authOverride && !provider.secret) {
        throw new Error("Endpoint API key is not configured.");
      }
      switch (provider.authType) {
        case "bearer":
          headers.set("Authorization", `Bearer ${provider.secret}`);
          break;
        case "api_key_header":
          headers.set(provider.authName, provider.secret);
          break;
        case "basic":
          headers.set(
            "Authorization",
            `Basic ${Buffer.from(`${provider.authUsername}:${provider.secret}`).toString("base64")}`,
          );
          break;
        case "query_param":
          url.searchParams.set(provider.authName, provider.secret);
          break;
        case "login":
          headers.set(
            "Authorization",
            `${provider.authName || "Bearer"} ${await this.tokenLoader(providerId, freshToken)}`,
          );
          break;
      }

      let body: string | undefined;
      if (provider.method === "POST") {
        headers.set("Content-Type", "application/json");
        body = provider.bodyTemplate ? fill(provider.bodyTemplate, resolvedVars, "body") : undefined;
      }

      return {
        url,
        method: provider.method,
        headers,
        body,
        timeoutMs: provider.timeoutMs,
        login: provider.authType === "login",
        secretParam: provider.authType === "query_param" ? provider.authName : undefined,
        map: provider.responseMap,
      };
    } catch (error) {
      throw new NotSentError(
        error instanceof Error ? error.message : "Could not prepare the provider request.",
        { cause: error },
      );
    }
  }
}

export class ProviderHttpClient {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async execute(request: Prepared): Promise<ProviderResponse> {
    const response = await this.fetcher(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(request.timeoutMs),
    });

    const shown = new URL(request.url);
    if (request.secretParam) shown.searchParams.delete(request.secretParam);
    console.info(
      `[provider-call] ${request.method} ${shown.pathname}${shown.search ? " (query redacted)" : ""}`,
    );

    const text = await response.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch (error) {
      console.warn(`[provider-call] ${request.method} ${shown.pathname} returned non-JSON response`);
      if (!(error instanceof SyntaxError)) throw error;
    }
    return { ok: response.ok, status: response.status, data };
  }
}

export class ProviderCallService {
  constructor(
    private readonly requestPreparer = new ProviderRequestPreparer(),
    private readonly httpClient = new ProviderHttpClient(),
  ) {}

  async call(
    providerId: string,
    service: ProviderService,
    vars: Vars,
  ): Promise<ProviderResponse> {
    let request = await this.requestPreparer.prepare(providerId, service, vars, false);
    let response = await this.httpClient.execute(request);
    if (request.login && response.status === 401) {
      request = await this.requestPreparer.prepare(providerId, service, vars, true);
      response = await this.httpClient.execute(request);
    }
    return { ...response, map: request.map };
  }
}

const providerCallService = new ProviderCallService();

export async function callProviderEndpoint(
  providerId: string,
  service: ProviderService,
  vars: Vars,
): Promise<ProviderResponse> {
  return providerCallService.call(providerId, service, vars);
}
