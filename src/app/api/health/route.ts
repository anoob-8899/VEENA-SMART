import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getVerifiedSession } from "@/lib/auth";
import { getGpsTrackerConfigStatus } from "@/lib/integrations/gps-tracker";
import { getNotificationChannelStatus } from "@/lib/integrations/notifications";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";

export async function GET() {
  let dbConnected = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  const { session } = await getVerifiedSession().catch(() => ({ session: null }));
  const isAdmin = session?.role === "ADMIN";

  return NextResponse.json({
    status: "ok",
    database: dbConnected ? "connected" : "disconnected",
    ...(isAdmin
      ? {
          integrations: {
            gpsTracker: getGpsTrackerConfigStatus(),
            notifications: getNotificationChannelStatus(),
            payments: getPaymentGatewayStatus(),
          },
        }
      : {}),
  });
}
