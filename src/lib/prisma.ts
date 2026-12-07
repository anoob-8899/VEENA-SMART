import fs from "node:fs";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export interface DatabaseConnectionDiagnostics {
  configured: boolean;
  poolerMode: "transaction" | "session" | "direct" | "unknown";
  host: string | null;
  port: string | null;
  pgbouncer: boolean;
  sslMode: string | null;
  connectionLimit: string | null;
  poolTimeout: string | null;
  connectTimeout: string | null;
}

const TRANSIENT_PRISMA_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);
const TRANSIENT_ERROR_PATTERNS = [
  /EMAXCONNSESSION/i,
  /ECHECKOUTFAILED/i,
  /max clients reached/i,
  /too many clients/i,
  /connection pool/i,
  /can't reach database server/i,
  /server has closed the connection/i,
  /connection terminated unexpectedly/i,
  /ECONNRESET/i,
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /EPIPE/i,
  /timed out/i,
];

function readLiteralDatabaseUrlFromDotEnv(envUrl: string): string {
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (!fs.existsSync(envPath)) return envUrl;
    const raw = fs.readFileSync(envPath, "utf8");
    const line = raw.split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
    if (!line) return envUrl;
    let literal = line.slice(line.indexOf("=") + 1).trim();
    if (
      (literal.startsWith('"') && literal.endsWith('"')) ||
      (literal.startsWith("'") && literal.endsWith("'"))
    ) {
      literal = literal.slice(1, -1);
    }
    if (
      literal.includes("$") &&
      literal !== envUrl &&
      literal.replace(/\$\{?[A-Za-z0-9_]+\}?/g, "") === envUrl
    ) {
      return literal;
    }
  } catch {
    // Ignore local .env read failures in serverless/edge environments
  }
  return envUrl;
}

/**
 * Normalizes a PostgreSQL connection URL for serverless runtime safety.
 *
 * Critical reliability fix:
 * Supabase Supavisor Session Mode (port 5432) caps total concurrent clients
 * at `pool_size: 15`, which causes `FATAL: (EMAXCONNSESSION)` across warm
 * Vercel serverless instances. At runtime, we route Supabase pooler traffic
 * through Transaction Mode (port 6543 + `pgbouncer=true`), which multiplexes
 * hundreds of serverless clients onto the backend pool while Prisma CLI
 * migrations continue using `DATABASE_URL` / `DIRECT_URL` directly via
 * `prisma.config.ts`.
 */
export function normalizeRuntimeDatabaseUrl(
  rawUrl: string | undefined,
  options?: { isProduction?: boolean; disableTransactionPooler?: boolean }
): { url: string | undefined; modified: boolean; diagnostics: DatabaseConnectionDiagnostics } {
  const emptyDiag: DatabaseConnectionDiagnostics = {
    configured: false,
    poolerMode: "unknown",
    host: null,
    port: null,
    pgbouncer: false,
    sslMode: null,
    connectionLimit: null,
    poolTimeout: null,
    connectTimeout: null,
  };

  if (!rawUrl) {
    return { url: undefined, modified: false, diagnostics: emptyDiag };
  }

  let effectiveUrl = rawUrl;
  let modified = false;
  const isProduction = options?.isProduction ?? process.env.NODE_ENV === "production";
  const disableTxPooler =
    options?.disableTransactionPooler ?? process.env.PRISMA_DISABLE_TRANSACTION_POOLER === "true";

  try {
    const parsed = new URL(effectiveUrl);
    const isSupabasePooler = parsed.hostname.includes("pooler.supabase.com");

    if (isSupabasePooler) {
      // Automatically switch Supabase Session Pooler (:5432) to Transaction Pooler (:6543)
      // for serverless runtime multiplexing unless explicitly disabled.
      if (!disableTxPooler && (!parsed.port || parsed.port === "5432")) {
        parsed.port = "6543";
        modified = true;
      }

      if (parsed.port === "6543" && parsed.searchParams.get("pgbouncer") !== "true") {
        parsed.searchParams.set("pgbouncer", "true");
        modified = true;
      }

      if (!parsed.searchParams.has("sslmode")) {
        parsed.searchParams.set("sslmode", "require");
        modified = true;
      }

      if (!parsed.searchParams.has("connection_limit")) {
        // Keep per-container pool lean for serverless while supporting small Promise.all batches
        parsed.searchParams.set("connection_limit", isProduction ? "3" : "5");
        modified = true;
      }

      if (!parsed.searchParams.has("pool_timeout")) {
        parsed.searchParams.set("pool_timeout", "20");
        modified = true;
      }

      if (!parsed.searchParams.has("connect_timeout")) {
        parsed.searchParams.set("connect_timeout", "10");
        modified = true;
      }

      effectiveUrl = parsed.toString();
    }

    const poolerMode: DatabaseConnectionDiagnostics["poolerMode"] = isSupabasePooler
      ? parsed.port === "6543"
        ? "transaction"
        : "session"
      : "direct";

    return {
      url: modified ? effectiveUrl : undefined,
      modified,
      diagnostics: {
        configured: true,
        poolerMode,
        host: parsed.hostname,
        port: parsed.port || "5432",
        pgbouncer: parsed.searchParams.get("pgbouncer") === "true",
        sslMode: parsed.searchParams.get("sslmode"),
        connectionLimit: parsed.searchParams.get("connection_limit"),
        poolTimeout: parsed.searchParams.get("pool_timeout"),
        connectTimeout: parsed.searchParams.get("connect_timeout"),
      },
    };
  } catch {
    return {
      url: undefined,
      modified: false,
      diagnostics: { ...emptyDiag, configured: true },
    };
  }
}

function resolveDatabaseConfig() {
  const envUrl = process.env.DATABASE_URL;
  if (!envUrl) {
    return normalizeRuntimeDatabaseUrl(undefined);
  }
  const literalUrl = readLiteralDatabaseUrlFromDotEnv(envUrl);
  const literalChanged = literalUrl !== envUrl;
  const normalized = normalizeRuntimeDatabaseUrl(literalUrl);
  return {
    url: normalized.url ?? (literalChanged ? literalUrl : undefined),
    modified: normalized.modified || literalChanged,
    diagnostics: normalized.diagnostics,
  };
}

const resolvedDbConfig = resolveDatabaseConfig();

export function getDatabaseConnectionDiagnostics(): DatabaseConnectionDiagnostics {
  return resolvedDbConfig.diagnostics;
}

export function isRetryablePrismaError(err: unknown): boolean {
  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return true;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_PRISMA_CODES.has(err.code);
  }
  if (err instanceof Prisma.PrismaClientUnknownRequestError) {
    return TRANSIENT_ERROR_PATTERNS.some((pattern) => pattern.test(err.message));
  }
  if (err instanceof Error) {
    return TRANSIENT_ERROR_PATTERNS.some((pattern) => pattern.test(err.message));
  }
  return false;
}

/**
 * Executes a read-only or safely idempotent database operation with bounded
 * exponential backoff + jitter for transient connection/pooler errors only.
 * Never retries validation, auth, schema, or constraint errors.
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  options?: { maxRetries?: number; baseDelayMs?: number; label?: string }
): Promise<T> {
  const maxRetries = Math.min(Math.max(options?.maxRetries ?? 2, 0), 3);
  const baseDelayMs = options?.baseDelayMs ?? 150;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !isRetryablePrismaError(err)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 100);
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          `[DB Retry] ${options?.label ?? "query"} attempt ${attempt + 1}/${maxRetries} after ${delay}ms`
        );
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedDbConfig.url ? { datasourceUrl: resolvedDbConfig.url } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.prisma = prisma;
