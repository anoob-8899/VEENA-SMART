import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Restores a literal `DATABASE_URL` from `.env` if Next.js `@next/env`'s
 * `dotenv-expand` stripped unescaped `$VAR` tokens in the local `.env`.
 */
function resolveDatabaseUrl(): string | undefined {
  const envUrl = process.env.DATABASE_URL;
  if (!envUrl) return undefined;
  let effectiveUrl = envUrl;
  let modified = false;

  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const raw = fs.readFileSync(envPath, "utf8");
      const line = raw.split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
      if (line) {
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
          effectiveUrl = literal;
          modified = true;
        }
      }
    }

    const parsed = new URL(effectiveUrl);
    const isProduction = process.env.NODE_ENV === "production";
    if (parsed.hostname.includes("pooler.supabase.com")) {
      if (parsed.port === "6543" && !parsed.searchParams.has("pgbouncer")) {
        parsed.searchParams.set("pgbouncer", "true");
        modified = true;
      }
      if (!parsed.searchParams.has("connection_limit")) {
        // Allow small concurrent query batches (Promise.all) without exhausting session pooler
        parsed.searchParams.set("connection_limit", isProduction ? "3" : "5");
        modified = true;
      }
      if (!parsed.searchParams.has("pool_timeout")) {
        parsed.searchParams.set("pool_timeout", "15");
        modified = true;
      }
      if (!parsed.searchParams.has("connect_timeout")) {
        parsed.searchParams.set("connect_timeout", "10");
        modified = true;
      }
      effectiveUrl = parsed.toString();
    }
  } catch {
    // Fall back to standard environment DATABASE_URL
  }

  return modified ? effectiveUrl : undefined;
}

const datasourceUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.prisma = prisma;
