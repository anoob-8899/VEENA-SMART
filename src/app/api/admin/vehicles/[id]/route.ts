import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const patchVehicleSchema = z.object({
  makeModel: z.string().trim().min(2).max(120).optional(),
  vehicleType: z.string().trim().min(2).max(60).optional(),
  vehicleCategory: z.enum(["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"]).optional(),
  assignedInstructorId: z.string().nullable().optional(),
  status: z.enum(["AVAILABLE", "ASSIGNED", "IN_TRAINING", "MAINTENANCE", "INACTIVE"]).optional(),
  gpsTrackerId: z.string().max(80).nullable().optional(),
  trackerProvider: z.string().max(80).nullable().optional(),
  maintenanceNotes: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vehicle update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.vehicle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const normalizedInstructorId =
      parsed.data.assignedInstructorId !== undefined
        ? parsed.data.assignedInstructorId?.trim() || null
        : undefined;
    const normalizedTrackerId =
      parsed.data.gpsTrackerId !== undefined
        ? parsed.data.gpsTrackerId?.trim() || null
        : undefined;
    const normalizedProvider =
      parsed.data.trackerProvider !== undefined
        ? parsed.data.trackerProvider?.trim() || null
        : undefined;
    const normalizedNotes =
      parsed.data.maintenanceNotes !== undefined
        ? parsed.data.maintenanceNotes?.trim() || null
        : undefined;

    if (normalizedInstructorId) {
      const inst = await prisma.instructorProfile.findUnique({
        where: { id: normalizedInstructorId },
        select: { id: true, isActive: true },
      });
      if (!inst || !inst.isActive) {
        return NextResponse.json({ error: "Selected instructor is not active." }, { status: 400 });
      }
    }

    const updatePayload = {
      ...(parsed.data.makeModel !== undefined ? { makeModel: parsed.data.makeModel } : {}),
      ...(parsed.data.vehicleType !== undefined ? { vehicleType: parsed.data.vehicleType } : {}),
      ...(parsed.data.vehicleCategory !== undefined ? { vehicleCategory: parsed.data.vehicleCategory } : {}),
      ...(normalizedInstructorId !== undefined ? { assignedInstructorId: normalizedInstructorId } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(normalizedTrackerId !== undefined ? { gpsTrackerId: normalizedTrackerId } : {}),
      ...(normalizedProvider !== undefined ? { trackerProvider: normalizedProvider } : {}),
      ...(normalizedNotes !== undefined ? { maintenanceNotes: normalizedNotes } : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    };

    const vehicle = await prisma.vehicle.update({
      where: { id },
      data: updatePayload,
    });

    if (
      normalizedInstructorId !== undefined &&
      normalizedInstructorId !== existing.assignedInstructorId
    ) {
      await prisma.vehicleAssignment.updateMany({
        where: { vehicleId: id, isActive: true },
        data: { isActive: false, unassignedAt: new Date() },
      });
      if (normalizedInstructorId) {
        await prisma.vehicleAssignment.create({
          data: {
            vehicleId: id,
            instructorId: normalizedInstructorId,
            assignedById: session.userId,
            isActive: true,
          },
        });
      }
    }

    if (normalizedTrackerId) {
      await prisma.vehicleTracker.upsert({
        where: { vehicleId: id },
        update: {
          deviceId: normalizedTrackerId,
          provider: normalizedProvider ?? existing.trackerProvider ?? "Installed GPS/SOS Unit",
        },
        create: {
          vehicleId: id,
          deviceId: normalizedTrackerId,
          provider: normalizedProvider ?? existing.trackerProvider ?? "Installed GPS/SOS Unit",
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
      details: updatePayload,
    });

    return NextResponse.json({ vehicle });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "GPS Tracker ID is already assigned to another vehicle." },
        { status: 409 }
      );
    }
    return handleApiError(err);
  }
}
