import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const webhookSchema = z.object({
  trackerId: z.string().min(2),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().optional(),
  heading: z.number().optional(),
  addressLabel: z.string().optional(),
  trackingState: z.enum(["LIVE", "LAST_KNOWN", "TEMPORARILY_UNAVAILABLE", "TRACKER_OFFLINE"]).default("LIVE"),
});

/**
 * Webhook receiver for Veena Driving School's existing GPS/SOS hardware.
 * Requires `x-tracker-secret` matching `GPS_TRACKER_WEBHOOK_SECRET`.
 */
export async function POST(req: Request) {
  const configuredSecret = process.env.GPS_TRACKER_WEBHOOK_SECRET?.trim();
  if (!configuredSecret) {
    return NextResponse.json(
      { error: "GPS_TRACKER_WEBHOOK_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  const providedSecret = req.headers.get("x-tracker-secret");
  if (providedSecret !== configuredSecret) {
    return NextResponse.json({ error: "Unauthorized tracker webhook." }, { status: 401 });
  }

  const body = await req.json();
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid GPS telemetry payload" }, { status: 400 });
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { gpsTrackerId: parsed.data.trackerId },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Unknown trackerId" }, { status: 404 });
  }

  const location = await prisma.vehicleLocation.create({
    data: {
      vehicleId: vehicle.id,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      speedKmh: parsed.data.speedKmh ?? null,
      heading: parsed.data.heading ?? null,
      addressLabel: parsed.data.addressLabel ?? null,
      trackingState: parsed.data.trackingState,
      isDemo: false,
    },
  });

  return NextResponse.json({ ok: true, locationId: location.id }, { status: 201 });
}
