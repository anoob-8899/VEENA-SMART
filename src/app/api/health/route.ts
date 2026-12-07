import { NextResponse } from "next/server";
import { getDatabaseConnectionDiagnostics, prisma } from "@/lib/prisma";
import { getVerifiedSession } from "@/lib/auth";
import { classifyApiError, generateRequestId } from "@/lib/api-utils";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getGpsTrackerConfigStatus } from "@/lib/integrations/gps-tracker";
import { getNotificationChannelStatus } from "@/lib/integrations/notifications";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";

const HEALTH_RATE_LIMIT_MAX = 30;
const HEALTH_RATE_LIMIT_WINDOW_MS = 60_000;

export async function GET(request: Request) {
  const requestId = generateRequestId();
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  // Lightweight liveness probe — verifies application server availability
  // without touching the database or consuming pool connections.
  if (mode === "live") {
    return NextResponse.json(
      {
        status: "ok",
        mode: "liveness",
        timestamp: new Date().toISOString(),
        requestId,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      }
    );
  }

  // Rate-limit readiness checks to prevent DB connection abuse
  const ip = getClientIp(request);
  const rate = checkRateLimit(`health:${ip}`, HEALTH_RATE_LIMIT_MAX, HEALTH_RATE_LIMIT_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: "Too many health check requests.",
        requestId,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store",
          "X-Request-Id": requestId,
        },
      }
    );
  }

  const dbStart = Date.now();
  let dbConnected = false;
  let dbLatencyMs: number | null = null;
  let dbErrorCode: string | null = null;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
    dbLatencyMs = Date.now() - dbStart;
  } catch (err) {
    dbConnected = false;
    dbLatencyMs = Date.now() - dbStart;
    const classified = classifyApiError(err);
    dbErrorCode = classified.code;
    console.error(`[Health Readiness Failed] requestId=${requestId} code=${classified.code}`);
  }

  const { session } = dbConnected
    ? await getVerifiedSession().catch(() => ({ session: null }))
    : { session: null };
  const isAdmin = session?.role === "ADMIN";
  const dbDiagnostics = getDatabaseConnectionDiagnostics();

  const body = {
    status: dbConnected ? "ok" : "degraded",
    mode: "readiness",
    database: dbConnected ? "connected" : "disconnected",
    latencyMs: dbLatencyMs,
    timestamp: new Date().toISOString(),
    requestId,
    ...(dbErrorCode ? { errorCode: dbErrorCode } : {}),
    ...(isAdmin
      ? {
          connection: {
            poolerMode: dbDiagnostics.poolerMode,
            port: dbDiagnostics.port,
            pgbouncer: dbDiagnostics.pgbouncer,
            connectionLimit: dbDiagnostics.connectionLimit,
            poolTimeout: dbDiagnostics.poolTimeout,
            connectTimeout: dbDiagnostics.connectTimeout,
          },
          integrations: {
            gpsTracker: getGpsTrackerConfigStatus(),
            notifications: getNotificationChannelStatus(),
            payments: getPaymentGatewayStatus(),
          },
        }
      : {}),
  };

  return NextResponse.json(body, {
    status: dbConnected ? 200 : 503,
    headers: {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
      ...(dbConnected ? {} : { "Retry-After": "3" }),
    },
  });
}
