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
    if (
      parsed.hostname.includes("pooler.supabase.com") &&
      (parsed.port || "5432") === "5432" &&
      !parsed.searchParams.has("connection_limit")
    ) {
      parsed.searchParams.set("connection_limit", "1");
      effectiveUrl = parsed.toString();
      modified = true;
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
