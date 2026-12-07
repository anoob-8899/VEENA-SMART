import assert from "node:assert/strict";
import "dotenv/config";
import { Prisma } from "@prisma/client";
import { normalizeRuntimeDatabaseUrl, prisma, withDbRetry } from "../src/lib/prisma";
import { classifyApiError, isTransientDatabaseError } from "../src/lib/api-utils";
import { AuthError } from "../src/lib/auth";
import { fetchJsonWithRetry, sanitizeUserErrorMessage } from "../src/lib/client-fetch";

async function run() {
  console.log("Running DB reliability & error-handling regression tests...");

  // 1. URL normalization: Supabase session pooler (:5432) -> transaction pooler (:6543)
  const prodNorm = normalizeRuntimeDatabaseUrl(
    "postgresql://postgres.ref:secret@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres",
    { isProduction: true }
  );
  assert.equal(prodNorm.modified, true);
  assert.equal(prodNorm.diagnostics.poolerMode, "transaction");
  assert.equal(prodNorm.diagnostics.port, "6543");
  assert.equal(prodNorm.diagnostics.pgbouncer, true);
  assert.equal(prodNorm.diagnostics.sslMode, "require");
  assert.equal(prodNorm.diagnostics.connectionLimit, "3");
  assert.equal(prodNorm.diagnostics.poolTimeout, "20");
  assert.equal(prodNorm.diagnostics.connectTimeout, "10");

  // Local Postgres stays direct and unmodified
  const localNorm = normalizeRuntimeDatabaseUrl(
    "postgresql://postgres:postgres@localhost:5432/veena_driving_school?schema=public",
    { isProduction: false }
  );
  assert.equal(localNorm.modified, false);
  assert.equal(localNorm.diagnostics.poolerMode, "direct");

  // 2. Exact production root-cause error: PrismaClientUnknownRequestError with EMAXCONNSESSION
  const sessionExhaustionErr = new Prisma.PrismaClientUnknownRequestError(
    "Error in connector: Error querying the database: FATAL: (EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15",
    { clientVersion: "6.19.3" }
  );
  const classifiedPool = classifyApiError(sessionExhaustionErr);
  assert.equal(classifiedPool.code, "DB_POOL_EXHAUSTED");
  assert.equal(classifiedPool.status, 503);
  assert.equal(classifiedPool.retryable, true);
  assert.equal(isTransientDatabaseError(sessionExhaustionErr), true);
  assert.ok(!/postgres|prisma|emaxconn/i.test(classifiedPool.message));

  // Schema mismatch must NOT be retryable
  const schemaErr = new Prisma.PrismaClientKnownRequestError("Column does not exist", {
    code: "P2022",
    clientVersion: "6.19.3",
  });
  const classifiedSchema = classifyApiError(schemaErr);
  assert.equal(classifiedSchema.code, "DB_SCHEMA_MISMATCH");
  assert.equal(classifiedSchema.status, 500);
  assert.equal(classifiedSchema.retryable, false);

  // Auth errors must NOT be misreported as DB errors
  const auth401 = classifyApiError(new AuthError("Session expired", 401));
  assert.equal(auth401.code, "AUTH_REQUIRED");
  assert.equal(auth401.status, 401);
  assert.equal(auth401.retryable, false);

  const auth403 = classifyApiError(new AuthError("Forbidden", 403));
  assert.equal(auth403.code, "FORBIDDEN");
  assert.equal(auth403.status, 403);
  assert.equal(auth403.retryable, false);

  // 3. Frontend error message sanitization
  assert.equal(
    sanitizeUserErrorMessage("Failed to load admin overview. Ensure PostgreSQL is connected."),
    "We’re having trouble refreshing your data."
  );
  assert.equal(
    sanitizeUserErrorMessage("Anything", 401),
    "Your session has expired. Please sign in again."
  );

  // 4. Client retry behavior (mocked global.fetch)
  const originalFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(
          JSON.stringify({ error: "Busy", code: "DB_POOL_EXHAUSTED", retryable: true }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const recovered = await fetchJsonWithRetry<{ ok: boolean }>("/api/test", {
      baseDelayMs: 10,
      maxDelayMs: 30,
      maxRetries: 3,
    });
    assert.equal(recovered.ok, true);
    assert.equal(calls, 3, "Should recover on 3rd attempt after two 503s");

    // Non-retryable 401 must fail immediately without retrying
    let authCalls = 0;
    globalThis.fetch = (async () => {
      authCalls += 1;
      return new Response(
        JSON.stringify({ error: "Auth required", code: "AUTH_REQUIRED", retryable: false }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await assert.rejects(() =>
      fetchJsonWithRetry("/api/test-auth", { baseDelayMs: 10, maxRetries: 3 })
    );
    assert.equal(authCalls, 1, "401 must never be retried");

    // Non-idempotent POST must NOT be retried even on 503
    let postCalls = 0;
    globalThis.fetch = (async () => {
      postCalls += 1;
      return new Response(JSON.stringify({ error: "Busy" }), { status: 503 });
    }) as typeof fetch;

    await assert.rejects(() =>
      fetchJsonWithRetry("/api/test-post", { method: "POST", baseDelayMs: 10, maxRetries: 3 })
    );
    assert.equal(postCalls, 1, "Non-idempotent POST must never be retried");
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5. Server-side withDbRetry recovers from transient error
  let serverAttempts = 0;
  const serverRes = await withDbRetry(
    async () => {
      serverAttempts += 1;
      if (serverAttempts === 1) throw sessionExhaustionErr;
      return "recovered";
    },
    { maxRetries: 2, baseDelayMs: 10, label: "unit-test" }
  );
  assert.equal(serverRes, "recovered");
  assert.equal(serverAttempts, 2);

  // 6. Live Supabase Transaction Pooler connectivity & concurrency verification
  const t0 = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const firstQueryMs = Date.now() - t0;

  const tBurst = Date.now();
  await Promise.all(Array.from({ length: 20 }, () => prisma.$queryRaw`SELECT 1`));
  const burst20Ms = Date.now() - tBurst;

  console.log("All regression tests PASSED!", {
    firstQueryMs,
    burst20ConcurrentMs: burst20Ms,
  });

  await prisma.$disconnect();
}

run().catch((err) => {
  console.error("Regression test FAILED:", err);
  process.exit(1);
});
