import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { expireAbandonedGuestReservations } from "@/lib/guest-reservations";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

function verifyCronAuth(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < 16) {
    return { ok: false, status: 503, error: "CRON_SECRET is not configured." };
  }
  const auth = req.headers.get("authorization")?.trim() ?? "";
  const expected = `Bearer ${secret}`;
  const bufA = Buffer.from(auth, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  return { ok: true };
}

async function handleCron(req: Request) {
  const auth = verifyCronAuth(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const result = await expireAbandonedGuestReservations(prisma);
    return NextResponse.json(
      {
        ok: true,
        expiredCount: result.expiredCount,
        checkedAt: new Date().toISOString(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[Cron Expire Guest Reservations Error]", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to run expiration check." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function GET(req: Request) {
  return handleCron(req);
}

export async function POST(req: Request) {
  return handleCron(req);
}
