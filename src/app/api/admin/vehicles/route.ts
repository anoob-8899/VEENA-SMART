import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const vehicleSchema = z.object({
  registrationNumber: z.string().min(4),
  makeModel: z.string().min(2),
  vehicleType: z.string().min(2),
  vehicleCategory: z.enum(["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"]),
  assignedInstructorId: z.string().nullable().optional(),
  status: z.enum(["AVAILABLE", "ASSIGNED", "IN_TRAINING", "MAINTENANCE", "INACTIVE"]).default("AVAILABLE"),
  gpsTrackerId: z.string().nullable().optional(),
  trackerProvider: z.string().nullable().optional(),
  maintenanceNotes: z.string().nullable().optional(),
});

export async function GET() {
  try {
    await requireRole(["ADMIN", "INSTRUCTOR"]);
    const vehicles = await prisma.vehicle.findMany({
      include: {
        assignedInstructor: { include: { user: { select: { fullName: true } } } },
        locations: { take: 1, orderBy: { recordedAt: "desc" } },
      },
      orderBy: { registrationNumber: "asc" },
    });
    return NextResponse.json({ vehicles });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = vehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vehicle payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: parsed.data.registrationNumber.toUpperCase().trim(),
        makeModel: parsed.data.makeModel.trim(),
        vehicleType: parsed.data.vehicleType.trim(),
        vehicleCategory: parsed.data.vehicleCategory,
        assignedInstructorId: parsed.data.assignedInstructorId || null,
        status: parsed.data.status,
        gpsTrackerId: parsed.data.gpsTrackerId || null,
        trackerProvider: parsed.data.trackerProvider || null,
        maintenanceNotes: parsed.data.maintenanceNotes || null,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_VEHICLE",
      entityType: "Vehicle",
      entityId: vehicle.id,
      details: { registrationNumber: vehicle.registrationNumber },
    });

    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
