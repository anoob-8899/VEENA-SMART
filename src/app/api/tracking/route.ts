import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { fetchVehicleTelemetry, getGpsTrackerConfigStatus } from "@/lib/integrations/gps-tracker";

export async function GET() {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const trackerConfig = getGpsTrackerConfigStatus();

    const vehicles = [];
    if (session.role === "STUDENT") {
      const stu = await prisma.studentProfile.findUnique({
        where: { userId: session.userId },
        include: {
          assignedInstructor: {
            include: {
              user: { select: { fullName: true } },
              vehicles: {
                where: { isActive: true },
                include: {
                  tracker: true,
                  locations: { take: 1, orderBy: { recordedAt: "desc" } },
                },
              },
            },
          },
        },
      });
      if (!stu) {
        return NextResponse.json({ trackerConfig, vehicles: [] });
      }

      const upcomingBookings = await prisma.booking.findMany({
        where: {
          studentId: stu.id,
          status: { in: ["CONFIRMED", "WAITING", "PENDING"] },
          vehicleId: { not: null },
        },
        include: {
          instructor: { include: { user: { select: { fullName: true } } } },
          vehicle: {
            include: {
              tracker: true,
              assignedInstructor: { include: { user: { select: { fullName: true } } } },
              locations: { take: 1, orderBy: { recordedAt: "desc" } },
            },
          },
        },
        orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
      });

      const seen = new Set<string>();
      for (const b of upcomingBookings) {
        if (b.vehicle && !seen.has(b.vehicle.id)) {
          seen.add(b.vehicle.id);
          const telemetry = await fetchVehicleTelemetry({
            vehicleId: b.vehicle.id,
            registrationNumber: b.vehicle.registrationNumber,
            trackerId: b.vehicle.gpsTrackerId,
            latestStored: b.vehicle.locations[0] ?? null,
          });
          vehicles.push({
            id: b.vehicle.id,
            registrationNumber: b.vehicle.registrationNumber,
            makeModel: b.vehicle.makeModel,
            vehicleStatus: b.vehicle.status,
            sessionStatus: b.status,
            dailyStatus: b.dailyStatus,
            sessionCode: b.bookingCode,
            sessionDate: b.scheduledDate.toISOString(),
            sessionTime: `${b.startTime} - ${b.endTime}`,
            instructorName:
              b.instructor?.user.fullName ??
              b.vehicle.assignedInstructor?.user.fullName ??
              "Assigned Instructor",
            trackerDeviceId: b.vehicle.tracker?.deviceId ?? b.vehicle.gpsTrackerId ?? null,
            trackerStatus: b.vehicle.tracker?.status ?? (b.vehicle.gpsTrackerId ? "ACTIVE" : "INACTIVE"),
            trackingAvailable: Boolean(b.vehicle.gpsTrackerId),
            telemetry,
          });
        }
      }

      // If no booking-specific vehicle yet, surface the assigned instructor's primary vehicle
      if (vehicles.length === 0 && stu.assignedInstructor?.vehicles.length) {
        for (const v of stu.assignedInstructor.vehicles) {
          if (seen.has(v.id)) continue;
          seen.add(v.id);
          const telemetry = await fetchVehicleTelemetry({
            vehicleId: v.id,
            registrationNumber: v.registrationNumber,
            trackerId: v.gpsTrackerId,
            latestStored: v.locations[0] ?? null,
          });
          vehicles.push({
            id: v.id,
            registrationNumber: v.registrationNumber,
            makeModel: v.makeModel,
            vehicleStatus: v.status,
            instructorName: stu.assignedInstructor.user.fullName,
            trackerDeviceId: v.tracker?.deviceId ?? v.gpsTrackerId ?? null,
            trackerStatus: v.tracker?.status ?? (v.gpsTrackerId ? "ACTIVE" : "INACTIVE"),
            trackingAvailable: Boolean(v.gpsTrackerId),
            telemetry,
          });
        }
      }
    } else {
      let instructorFilter: { assignedInstructorId?: string } = {};
      if (session.role === "INSTRUCTOR") {
        const inst = await prisma.instructorProfile.findUnique({
          where: { userId: session.userId },
          select: { id: true },
        });
        if (!inst) {
          return NextResponse.json({ trackerConfig, vehicles: [] });
        }
        instructorFilter = { assignedInstructorId: inst.id };
      }

      const allVehicles = await prisma.vehicle.findMany({
        where: { isActive: true, ...instructorFilter },
        include: {
          tracker: true,
          assignedInstructor: { include: { user: { select: { fullName: true } } } },
          locations: { take: 1, orderBy: { recordedAt: "desc" } },
        },
      });

      for (const v of allVehicles) {
        vehicles.push({
          id: v.id,
          registrationNumber: v.registrationNumber,
          makeModel: v.makeModel,
          vehicleStatus: v.status,
          instructorName: v.assignedInstructor?.user.fullName ?? "Unassigned",
          trackerDeviceId: v.tracker?.deviceId ?? v.gpsTrackerId ?? null,
          trackerStatus: v.tracker?.status ?? (v.gpsTrackerId ? "ACTIVE" : "INACTIVE"),
          trackingAvailable: Boolean(v.gpsTrackerId),
          telemetry: await fetchVehicleTelemetry({
            vehicleId: v.id,
            registrationNumber: v.registrationNumber,
            trackerId: v.gpsTrackerId,
            latestStored: v.locations[0] ?? null,
          }),
        });
      }
    }

    return NextResponse.json({ trackerConfig, vehicles });
  } catch (err) {
    return handleApiError(err);
  }
}
