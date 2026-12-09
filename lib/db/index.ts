import "server-only";
import { Pool } from "pg";

declare global {
  var __vtuPostgresPool: Pool | undefined;
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL must be set before connecting to PostgreSQL.");
  }

  if (!globalThis.__vtuPostgresPool) {
    const poolMax = readPositiveInteger(process.env.DB_POOL_MAX, 10, 1, 50);
    const connectionTimeoutMillis = readPositiveInteger(
      process.env.DB_CONNECTION_TIMEOUT_MS,
      15_000,
      1_000,
      60_000,
    );
    const idleTimeoutMillis = readPositiveInteger(
      process.env.DB_IDLE_TIMEOUT_MS,
      30_000,
      1_000,
      300_000,
    );
    const statementTimeoutMillis = readPositiveInteger(
      process.env.DB_STATEMENT_TIMEOUT_MS,
      30_000,
      1_000,
      300_000,
    );
    const pool = new Pool({
      connectionString: secureConnectionString(connectionString),
      max: poolMax,
      idleTimeoutMillis,
      connectionTimeoutMillis,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      query_timeout: statementTimeoutMillis,
      options: `-c statement_timeout=${statementTimeoutMillis}`,
    });
    pool.on("error", (error) => {
      console.error("[db] Idle PostgreSQL client error", error);
    });
    globalThis.__vtuPostgresPool = pool;
  }
  return globalThis.__vtuPostgresPool;
}

function secureConnectionString(connectionString: string): string {
  const url = new URL(connectionString);
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

function readPositiveInteger(
  rawValue: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (!rawValue) return fallback;
  const value = Number(rawValue);
  return Number.isInteger(value) && value >= minimum && value <= maximum ? value : fallback;
}

export async function checkDatabaseConnection(): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await getPool().query("SELECT 1");
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 500));
      }
    }
  }
  throw lastError;
}
