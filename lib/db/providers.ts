import "server-only";
import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import type {
  AuthType,
  HttpMethod,
  NetworkOption,
  Provider,
  ProviderEndpoint,
  ProviderKind,
  ProviderHeader,
  ProviderService,
  ResponseMap,
} from "@/lib/admin/providers";

export type ProviderFields = {
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  authType: AuthType;
  authName: string;
  authUsername: string;
  secret: string;
  enabled: boolean;
  priority: number;
  timeoutMs: number;
};

export type EndpointFields = {
  service: ProviderService;
  method: HttpMethod;
  path: string;
  bodyTemplate: string;
  headers: ProviderHeader[];
  responseMap: ResponseMap;
  authTypeOverride: "api_key_header" | null;
  authSecretOverride: string;
  active: boolean;
};

export type NetworkCodeFields = { networkId: string; code: string };
export type CableOperatorCodeFields = { operatorId: string; code: string };

type ProviderRow = {
  id: string;
  name: string;
  kind: ProviderKind;
  base_url: string;
  auth_type: AuthType;
  auth_name: string;
  auth_username: string;
  has_secret: boolean;
  enabled: boolean;
  priority: number;
  timeout_ms: number;
};

type EndpointRow = {
  id: string;
  provider_id: string;
  service: ProviderService;
  method: HttpMethod;
  path: string;
  body_template: string;
  headers: ProviderHeader[] | null;
  response_map: ResponseMap | null;
  auth_type_override: "api_key_header" | null;
  has_auth_secret_override: boolean;
  active: boolean;
};

const changed = (result: { rowCount: number | null }) => (result.rowCount ?? 0) > 0;

const toEndpoint = (row: EndpointRow): ProviderEndpoint => ({
  id: row.id,
  service: row.service,
  method: row.method,
  path: row.path,
  bodyTemplate: row.body_template,
  headers: row.headers ?? [],
  responseMap: row.response_map ?? {},
  authTypeOverride: row.auth_type_override,
  hasAuthSecretOverride: row.has_auth_secret_override,
  active: row.active,
});

export async function getProviders(): Promise<Provider[]> {
  const pool = getPool();
  const [providers, endpoints, codes, cableCodes] = await Promise.all([
    pool.query<ProviderRow>(
      `select id, name, kind, base_url, auth_type, auth_name, auth_username,
              secret_enc is not null as has_secret, enabled, priority, timeout_ms
       from providers order by priority, name`,
    ),
    pool.query<EndpointRow>(
      `select e.id, e.provider_id, e.service, e.method, e.path, e.body_template, e.headers, e.response_map,
              e.auth_type_override, e.auth_secret_override_enc is not null as has_auth_secret_override, e.active
         from provider_endpoints e
        order by e.service`,
    ),
    pool.query<{ provider_id: string; network_id: string; code: string }>(
      "select provider_id, network_id, code from provider_network_codes",
    ),
    pool.query<{ provider_id: string; operator_id: string; code: string }>(
      "select provider_id, operator_id, code from provider_cable_codes",
    ),
  ]);

  const byProvider = new Map<string, ProviderEndpoint[]>();
  for (const row of endpoints.rows) {
    const list = byProvider.get(row.provider_id) ?? [];
    list.push(toEndpoint(row));
    byProvider.set(row.provider_id, list);
  }

  const codesByProvider = new Map<string, Record<string, string>>();
  for (const row of codes.rows) {
    const map = codesByProvider.get(row.provider_id) ?? {};
    map[row.network_id] = row.code;
    codesByProvider.set(row.provider_id, map);
  }

  const cableCodesByProvider = new Map<string, Record<string, string>>();
  for (const row of cableCodes.rows) {
    const map = cableCodesByProvider.get(row.provider_id) ?? {};
    map[row.operator_id] = row.code;
    cableCodesByProvider.set(row.provider_id, map);
  }

  return providers.rows.map((provider) => ({
    id: provider.id,
    name: provider.name,
    kind: provider.kind,
    baseUrl: provider.base_url,
    authType: provider.auth_type,
    authName: provider.auth_name,
    authUsername: provider.auth_username,
    hasSecret: provider.has_secret,
    enabled: provider.enabled,
    priority: provider.priority,
    timeoutMs: provider.timeout_ms,
    networkCodes: codesByProvider.get(provider.id) ?? {},
    cableCodes: cableCodesByProvider.get(provider.id) ?? {},
    endpoints: byProvider.get(provider.id) ?? [],
  }));
}

export async function createProvider(id: string, provider: ProviderFields): Promise<boolean> {
  return changed(
    await getPool().query(
      `insert into providers
         (id, name, kind, base_url, auth_type, auth_name, auth_username, secret_enc, enabled, priority, timeout_ms)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        provider.name,
        provider.kind,
        provider.baseUrl,
        provider.authType,
        provider.authName,
        provider.authUsername,
        provider.secret ? encryptSecret(provider.secret) : null,
        provider.enabled,
        provider.priority,
        provider.timeoutMs,
      ],
    ),
  );
}

export async function updateProvider(id: string, provider: ProviderFields): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query(
      `update providers set
         name = $2, kind = $3, base_url = $4, auth_type = $5, auth_name = $6, auth_username = $7,
         secret_enc = case when $5 = 'none' then null else coalesce($8, secret_enc) end,
         enabled = $9, priority = $10, timeout_ms = $11, updated_at = now()
       where id = $1`,
      [
        id,
        provider.name,
        provider.kind,
        provider.baseUrl,
        provider.authType,
        provider.authName,
        provider.authUsername,
        provider.secret ? encryptSecret(provider.secret) : null,
        provider.enabled,
        provider.priority,
        provider.timeoutMs,
      ],
  );
  await pool.query("delete from provider_tokens where provider_id = $1", [id]);
  return changed(result);
}

export async function setProviderEnabled(id: string, enabled: boolean): Promise<boolean> {
  return changed(
    await getPool().query("update providers set enabled = $2, updated_at = now() where id = $1", [id, enabled]),
  );
}

export async function deleteProvider(id: string): Promise<boolean> {
  return changed(await getPool().query("delete from providers where id = $1", [id]));
}

export async function saveEndpoint(providerId: string, endpoint: EndpointFields): Promise<boolean> {
  const pool = getPool();
  const encryptedOverride = endpoint.authSecretOverride
    ? encryptSecret(endpoint.authSecretOverride)
    : null;
  const result = await pool.query(
      `insert into provider_endpoints (
         id, provider_id, service, method, path, body_template, headers, response_map, active,
         auth_type_override, auth_name_override, auth_secret_override_enc
       )
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, $12)
       on conflict (provider_id, service) do update
         set method = excluded.method, path = excluded.path, body_template = excluded.body_template,
             headers = excluded.headers, response_map = excluded.response_map, active = excluded.active,
             auth_type_override = excluded.auth_type_override,
             auth_name_override = excluded.auth_name_override,
             auth_secret_override_enc = case
               when excluded.auth_type_override is null then null
               when $12::text is not null then $12
               else provider_endpoints.auth_secret_override_enc
             end`,
      [
        randomUUID(),
        providerId,
        endpoint.service,
        endpoint.method,
        endpoint.path,
        endpoint.bodyTemplate,
        JSON.stringify(endpoint.headers),
        JSON.stringify(endpoint.responseMap),
        endpoint.active,
        endpoint.authTypeOverride,
        endpoint.authTypeOverride ? "Authorization" : "",
        encryptedOverride,
      ],
  );
  await pool.query("delete from provider_tokens where provider_id = $1", [providerId]);
  return changed(result);
}

export async function setEndpointActive(
  providerId: string,
  endpointId: string,
  active: boolean,
): Promise<boolean> {
  return changed(
    await getPool().query("update provider_endpoints set active = $3 where id = $1 and provider_id = $2", [
      endpointId,
      providerId,
      active,
    ]),
  );
}

export async function deleteEndpoint(providerId: string, endpointId: string): Promise<boolean> {
  return changed(
    await getPool().query("delete from provider_endpoints where id = $1 and provider_id = $2", [endpointId, providerId]),
  );
}

export async function getProviderForCall(
  providerId: string,
  service: ProviderService,
  includeDisabled = false,
) {
  const [providerResult, codesResult, cableCodesResult] = await Promise.all([
    getPool().query<
      Omit<ProviderRow, "has_secret"> & {
        secret_enc: string | null;
        endpoint_method: HttpMethod;
        endpoint_path: string;
        endpoint_body: string;
        endpoint_headers: ProviderHeader[] | null;
        endpoint_map: ResponseMap | null;
        endpoint_auth_type_override: "api_key_header" | null;
        endpoint_auth_name_override: string | null;
        endpoint_auth_secret_override_enc: string | null;
      }
    >(
      `select p.id, p.name, p.kind, p.base_url, p.auth_type, p.auth_name, p.auth_username, p.secret_enc,
              p.enabled, p.priority, p.timeout_ms,
              e.method as endpoint_method, e.path as endpoint_path, e.body_template as endpoint_body,
              e.headers as endpoint_headers, e.response_map as endpoint_map,
              e.auth_type_override as endpoint_auth_type_override,
              e.auth_name_override as endpoint_auth_name_override,
              e.auth_secret_override_enc as endpoint_auth_secret_override_enc
       from providers p
       join provider_endpoints e on e.provider_id = p.id and e.service = $2 and e.active
       where p.id = $1 and ($3::boolean or p.enabled)`,
      [providerId, service, includeDisabled],
    ),
    getPool().query<{ network_id: string; code: string }>(
      "select network_id, code from provider_network_codes where provider_id = $1",
      [providerId],
    ),
    getPool().query<{ operator_id: string; code: string }>(
      "select operator_id, code from provider_cable_codes where provider_id = $1",
      [providerId],
    ),
  ]);

  const row = providerResult.rows[0];
  if (!row) return null;

  const networkCodes = Object.fromEntries(codesResult.rows.map((item) => [item.network_id, item.code]));
  const cableCodes = Object.fromEntries(cableCodesResult.rows.map((item) => [item.operator_id, item.code]));

  return {
    id: row.id,
    baseUrl: row.base_url,
    authType: row.endpoint_auth_type_override ?? row.auth_type,
    authName: row.endpoint_auth_type_override ? row.endpoint_auth_name_override ?? "" : row.auth_name,
    authUsername: row.auth_username,
    secret: row.endpoint_auth_type_override
      ? row.endpoint_auth_secret_override_enc
        ? decryptSecret(row.endpoint_auth_secret_override_enc)
        : ""
      : row.secret_enc
        ? decryptSecret(row.secret_enc)
        : "",
    authOverride: row.endpoint_auth_type_override !== null,
    timeoutMs: row.timeout_ms,
    method: row.endpoint_method,
    path: row.endpoint_path,
    bodyTemplate: row.endpoint_body,
    headers: row.endpoint_headers ?? [],
    responseMap: row.endpoint_map ?? {},
    networkCodes,
    cableCodes,
  };
}

export async function listDataPlanCatalogProviderIds(): Promise<string[]> {
  const { rows } = await getPool().query<{ id: string }>(
    `select p.id
     from providers p
     join provider_endpoints e on e.provider_id = p.id
     where e.service = 'data_plans' and e.active
     order by p.priority, p.name`,
  );
  return rows.map((row) => row.id);
}

export async function listCablePlanCatalogProviderIds(): Promise<string[]> {
  const { rows } = await getPool().query<{ id: string }>(
    `select p.id
     from providers p
     join provider_endpoints e on e.provider_id = p.id
     where e.service = 'cable_plans' and e.active
     order by p.priority, p.name`,
  );
  return rows.map((row) => row.id);
}

export async function getCachedToken(providerId: string): Promise<string | null> {
  const { rows } = await getPool().query<{ token_enc: string }>(
    "select token_enc from provider_tokens where provider_id = $1 and expires_at > now()",
    [providerId],
  );
  return rows[0] ? decryptSecret(rows[0].token_enc) : null;
}

export async function saveToken(providerId: string, token: string, expiresAt: Date): Promise<void> {
  await getPool().query(
    `insert into provider_tokens (provider_id, token_enc, expires_at) values ($1, $2, $3)
     on conflict (provider_id) do update
       set token_enc = excluded.token_enc, expires_at = excluded.expires_at, updated_at = now()`,
    [providerId, encryptSecret(token), expiresAt],
  );
}

export async function listNetworkOptions(): Promise<NetworkOption[]> {
  const { rows } = await getPool().query<NetworkOption>(
    "select id, name from networks order by sort_order, name",
  );
  return rows;
}

export async function getCableOperatorCodes(providerId: string): Promise<Record<string, string>> {
  const { rows } = await getPool().query<{ operator_id: string; code: string }>(
    "select operator_id, code from provider_cable_codes where provider_id = $1",
    [providerId],
  );
  return Object.fromEntries(rows.map((row) => [row.operator_id, row.code]));
}

export async function getNetworkCodes(providerId: string): Promise<Record<string, string>> {
  const { rows } = await getPool().query<{ network_id: string; code: string }>(
    "select network_id, code from provider_network_codes where provider_id = $1",
    [providerId],
  );
  return Object.fromEntries(rows.map((row) => [row.network_id, row.code]));
}

export async function listCableOperatorOptions(): Promise<NetworkOption[]> {
  const { rows } = await getPool().query<NetworkOption>(
    "select id, name from cable_operators order by sort_order, name",
  );
  return rows;
}

export async function saveNetworkCodes(providerId: string, codes: NetworkCodeFields[]): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const exists = await client.query("select 1 from providers where id = $1", [providerId]);
    if (!exists.rowCount) {
      await client.query("rollback");
      return false;
    }
    await client.query("delete from provider_network_codes where provider_id = $1", [providerId]);
    if (codes.length > 0) {
      await client.query(
        `insert into provider_network_codes (provider_id, network_id, code)
         select $1, t.network_id, t.code
         from unnest($2::text[], $3::text[]) as t(network_id, code)`,
        [providerId, codes.map((code) => code.networkId), codes.map((code) => code.code)],
      );
    }
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function saveCableOperatorCodes(
  providerId: string,
  codes: CableOperatorCodeFields[],
): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const exists = await client.query("select 1 from providers where id = $1", [providerId]);
    if (!exists.rowCount) {
      await client.query("rollback");
      return false;
    }
    await client.query("delete from provider_cable_codes where provider_id = $1", [providerId]);
    if (codes.length > 0) {
      await client.query(
        `insert into provider_cable_codes (provider_id, operator_id, code)
         select $1, t.operator_id, t.code
         from unnest($2::text[], $3::text[]) as t(operator_id, code)`,
        [providerId, codes.map((code) => code.operatorId), codes.map((code) => code.code)],
      );
    }
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function getNetworkCode(providerId: string, networkId: string): Promise<string | number> {
  const { rows } = await getPool().query<{ code: string }>(
    "select code from provider_network_codes where provider_id = $1 and network_id = $2",
    [providerId, networkId],
  );
  const code = rows[0]?.code;
  if (!code) return networkId;
  return /^\d+$/.test(code) ? Number(code) : code;
}
