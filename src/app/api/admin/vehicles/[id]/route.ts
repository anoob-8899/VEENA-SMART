import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const patchVehicleSchema = z.object({
  makeModel: z.string().min(2).optional(),
  vehicleType: z.string().min(2).optional(),
  vehicleCategory: z.enum(["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"]).optional(),
  assignedInstructorId: z.string().nullable().optional(),
  status: z.enum(["AVAILABLE", "ASSIGNED", "IN_TRAINING", "MAINTENANCE", "INACTIVE"]).optional(),
  gpsTrackerId: z.string().nullable().optional(),
  trackerProvider: z.string().nullable().optional(),
  maintenanceNotes: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vehicle update payload" }, { status: 400 });
    }

    const existing = await prisma.vehicle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const vehicle = await prisma.vehicle.update({
      where: { id },
      data: parsed.data,
    });

    if (
      parsed.data.assignedInstructorId !== undefined &&
      parsed.data.assignedInstructorId !== existing.assignedInstructorId
    ) {
      await prisma.vehicleAssignment.updateMany({
        where: { vehicleId: id, isActive: true },
        data: { isActive: false, unassignedAt: new Date() },
      });
      if (parsed.data.assignedInstructorId) {
        await prisma.vehicleAssignment.create({
          data: {
            vehicleId: id,
            instructorId: parsed.data.assignedInstructorId,
            assignedById: session.userId,
            isActive: true,
          },
        });
      }
    }

    if (parsed.data.gpsTrackerId) {
      await prisma.vehicleTracker.upsert({
        where: { vehicleId: id },
        update: {
          deviceId: parsed.data.gpsTrackerId,
          provider: parsed.data.trackerProvider ?? existing.trackerProvider ?? "Installed GPS/SOS Unit",
        },
        create: {
          vehicleId: id,
          deviceId: parsed.data.gpsTrackerId,
          provider: parsed.data.trackerProvider ?? existing.trackerProvider ?? "Installed GPS/SOS Unit",
          status: "ACTIVE",
        },
      });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_UPDATED_VEHICLE",
      entityType: "Vehicle",
      entityId: id,
      details: parsed.data,
    });

    return NextResponse.json({ vehicle });
  } catch (err) {
    return handleApiError(err);
  }
}
