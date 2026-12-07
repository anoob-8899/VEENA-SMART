import { prisma } from "@/lib/prisma";
import { formatTime12h, getIstDateKey, getIstDayBounds } from "@/lib/timezone";

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

export async function findOperationalDutyConflict(params: {
  excludeSessionId?: string;
  instructorId: string;
  vehicleId: string | null;
  scheduledDate: Date;
  startTime: string;
  endTime: string;
}): Promise<string | null> {
  const dateKey = getIstDateKey(params.scheduledDate);
  const { startUtc, endUtc } = getIstDayBounds(dateKey);

  const [otherDuties, sameDayBookings] = await Promise.all([
    prisma.practiceSession.findMany({
      where: {
        ...(params.excludeSessionId ? { id: { not: params.excludeSessionId } } : {}),
        isOperationalDuty: true,
        taskStatus: { not: "CANCELLED" },
        scheduledDate: { gte: startUtc, lt: endUtc },
        OR: [
          { instructorId: params.instructorId },
          ...(params.vehicleId ? [{ vehicleId: params.vehicleId }] : []),
        ],
      },
      select: {
        sessionCode: true,
        title: true,
        instructorId: true,
        vehicleId: true,
        startTime: true,
        endTime: true,
      },
    }),
    prisma.booking.findMany({
      where: {
        scheduledDate: { gte: startUtc, lt: endUtc },
        status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
        dailyStatus: { not: "POSTPONED" },
        OR: [
          { instructorId: params.instructorId },
          ...(params.vehicleId ? [{ vehicleId: params.vehicleId }] : []),
        ],
      },
      select: {
        bookingCode: true,
        instructorId: true,
        vehicleId: true,
        startTime: true,
        endTime: true,
      },
    }),
  ]);

  const dutyInstructorConflict = otherDuties.find(
    (d) =>
      d.instructorId === params.instructorId &&
      timesOverlap(params.startTime, params.endTime, d.startTime, d.endTime)
  );
  if (dutyInstructorConflict) {
    return `Instructor is already assigned to "${dutyInstructorConflict.title || dutyInstructorConflict.sessionCode}" (${formatTime12h(dutyInstructorConflict.startTime)} – ${formatTime12h(dutyInstructorConflict.endTime)}).`;
  }

  const bookingInstructorConflict = sameDayBookings.find(
    (b) =>
      b.instructorId === params.instructorId &&
      timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
  );
  if (bookingInstructorConflict) {
    return `Instructor already has an active session (${bookingInstructorConflict.bookingCode} at ${formatTime12h(bookingInstructorConflict.startTime)} – ${formatTime12h(bookingInstructorConflict.endTime)}).`;
  }

  if (params.vehicleId) {
    const dutyVehicleConflict = otherDuties.find(
      (d) =>
        d.vehicleId === params.vehicleId &&
        timesOverlap(params.startTime, params.endTime, d.startTime, d.endTime)
    );
    if (dutyVehicleConflict) {
      return `Selected vehicle is already assigned to "${dutyVehicleConflict.title || dutyVehicleConflict.sessionCode}" (${formatTime12h(dutyVehicleConflict.startTime)} – ${formatTime12h(dutyVehicleConflict.endTime)}).`;
    }

    const bookingVehicleConflict = sameDayBookings.find(
      (b) =>
        b.vehicleId === params.vehicleId &&
        timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
    );
    if (bookingVehicleConflict) {
      return `Selected vehicle is already reserved for booking ${bookingVehicleConflict.bookingCode} (${formatTime12h(bookingVehicleConflict.startTime)} – ${formatTime12h(bookingVehicleConflict.endTime)}).`;
    }
  }

  return null;
}
