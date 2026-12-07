import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { acquireBookingSlotLocks } from "@/lib/guest-reservations";
import { syncCompletedBookingAttendanceTx } from "@/lib/attendance-service";
import { getIstDateKey, getIstDayBounds, parseIstDate } from "@/lib/timezone";

const updateBookingSchema = z.object({
  action: z.enum(["RESCHEDULE", "UPDATE", "CALL_NEXT"]).optional(),
  status: z.enum(["PENDING", "CONFIRMED", "WAITING", "COMPLETED", "CANCELLED"]).optional(),
  dailyStatus: z
    .enum(["SCHEDULED", "CALLED", "WAITING", "PRACTISING", "COMPLETED", "POSTPONED"])
    .optional(),
  dailyStatusNote: z.string().max(250).nullable().optional(),
  instructorId: z.string().optional(),
  vehicleId: z.string().nullable().optional(),
  scheduledDate: z.string().optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  cancelledReason: z.string().max(250).optional(),
  location: z.string().max(200).nullable().optional(),
  notes: z.string().max(300).optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

const DAILY_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "Scheduled for your session",
  CALLED: "Your instructor has called you to report",
  WAITING: "Waiting in queue for your turn",
  PRACTISING: "Your session has started — currently practising",
  COMPLETED: "Session completed",
  POSTPONED: "Session postponed by instructor/admin",
};

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid booking update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        student: { select: { id: true, status: true, user: { select: { id: true, fullName: true } } } },
        instructor: { include: { user: { select: { id: true, fullName: true } } } },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (session.role === "STUDENT") {
      if (!existing.student || existing.student.user.id !== session.userId) {
        return NextResponse.json({ error: "Cannot modify another student's booking" }, { status: 403 });
      }
      if (!["APPROVED", "ACTIVE"].includes(existing.student.status)) {
        return NextResponse.json(
          { error: "Your account status does not permit booking changes." },
          { status: 403 }
        );
      }
      const isReschedule = parsed.data.action === "RESCHEDULE";
      if (!isReschedule && parsed.data.status !== "CANCELLED") {
        return NextResponse.json(
          { error: "Students can only cancel or reschedule their own bookings" },
          { status: 403 }
        );
      }
      if (parsed.data.status === "CANCELLED" && !["PENDING", "CONFIRMED", "WAITING"].includes(existing.status)) {
        return NextResponse.json(
          { error: "Only active or waiting bookings can be cancelled." },
          { status: 400 }
        );
      }
      if (isReschedule) {
        if (!["PENDING", "CONFIRMED", "WAITING"].includes(existing.status)) {
          return NextResponse.json(
            { error: "Only active bookings can be rescheduled." },
            { status: 400 }
          );
        }
        if (!parsed.data.scheduledDate || !parsed.data.startTime || !parsed.data.endTime) {
          return NextResponse.json(
            { error: "New date, start time, and end time are required to reschedule." },
            { status: 400 }
          );
        }
        if (toMinutes(parsed.data.endTime) <= toMinutes(parsed.data.startTime)) {
          return NextResponse.json({ error: "End time must be after start time." }, { status: 400 });
        }
      }
    }

    if (session.role === "INSTRUCTOR") {
      if (existing.instructor.user.id !== session.userId) {
        return NextResponse.json({ error: "Cannot modify another instructor's session" }, { status: 403 });
      }
      if (
        parsed.data.status &&
        !["COMPLETED", "CONFIRMED", "CANCELLED", "WAITING"].includes(parsed.data.status)
      ) {
        return NextResponse.json(
          { error: "Instructors can only confirm, wait, complete, or cancel assigned sessions" },
          { status: 403 }
        );
      }
    }

    // Action: CALL_NEXT for a WAITING H-Practice booking
    if (parsed.data.action === "CALL_NEXT") {
      if (session.role === "STUDENT") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (existing.sessionType !== "H_PRACTICE" || existing.status !== "WAITING") {
        return NextResponse.json(
          { error: "Only WAITING H-practice bookings can be called next." },
          { status: 400 }
        );
      }

      const callResult = await prisma.$transaction(
        async (tx) => {
          const existingDateKey = getIstDateKey(existing.scheduledDate);
          const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(existingDateKey);
          await acquireBookingSlotLocks(tx, [`booking-slot:${existingDateKey}:H_PRACTICE`]);

          const hCapSetting = await tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } });
          const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));

          const activeSameSlot = await tx.booking.findMany({
            where: {
              id: { not: existing.id },
              sessionType: "H_PRACTICE",
              scheduledDate: { gte: dayStart, lt: dayEnd },
              status: { in: ["CONFIRMED", "PENDING"] },
              dailyStatus: { not: "POSTPONED" },
            },
            select: { startTime: true, endTime: true },
          });
          const occupiedCount = activeSameSlot.filter((b) =>
            timesOverlap(existing.startTime, existing.endTime, b.startTime, b.endTime)
          ).length;

          if (occupiedCount >= hCapacity) {
            throw new Error(
              "CONFLICT:H-practice track is currently occupied. Complete or postpone the active student first."
            );
          }

          const promoted = await tx.booking.update({
            where: { id: existing.id },
            data: {
              status: "CONFIRMED",
              dailyStatus: "CALLED",
              dailyStatusUpdatedAt: new Date(),
              queuePosition: null,
            },
          });

          await tx.bookingQueue.updateMany({
            where: { bookingId: existing.id, status: "WAITING" },
            data: { status: "PROMOTED", promotedAt: new Date() },
          });

          return promoted;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      ).catch((err: unknown) => {
        if (err instanceof Error && err.message.startsWith("CONFLICT:")) {
          return { conflictError: err.message.replace("CONFLICT:", "") };
        }
        throw err;
      });

      if ("conflictError" in callResult) {
        return NextResponse.json({ error: callResult.conflictError }, { status: 409 });
      }

      await renumberHQueue(existing.scheduledDate, existing.startTime);

      if (existing.student?.user?.id) {
        await dispatchNotification({
          userId: existing.student.user.id,
          title: `Called for H-Practice: ${existing.bookingCode}`,
          message: `You have been called next for the H-practice track (${existing.startTime}-${existing.endTime}). Please report to the track.`,
          type: "BOOKING",
          linkUrl: "/student/bookings",
        });
      }

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "H_QUEUE_CALLED_NEXT",
        entityType: "Booking",
        entityId: id,
        details: { bookingCode: existing.bookingCode },
      });

      return NextResponse.json({ booking: callResult });
    }

    // Handle Reschedule in a Serializable transaction
    if (
      parsed.data.action === "RESCHEDULE" &&
      parsed.data.scheduledDate &&
      parsed.data.startTime &&
      parsed.data.endTime
    ) {
      const newDate = parseIstDate(parsed.data.scheduledDate);
      if (!newDate) {
        return NextResponse.json({ error: "Invalid scheduledDate" }, { status: 400 });
      }
      const newDateKey = getIstDateKey(newDate);
      const { startUtc: newDayStart, endUtc: newDayEnd } = getIstDayBounds(newDateKey);

      const newStart = parsed.data.startTime;
      const newEnd = parsed.data.endTime;
      if (toMinutes(newEnd) <= toMinutes(newStart)) {
        return NextResponse.json({ error: "End time must be after start time." }, { status: 400 });
      }

      const targetInstructorId =
        session.role === "ADMIN" && parsed.data.instructorId
          ? parsed.data.instructorId
          : existing.instructorId;
      const targetVehicleId =
        session.role === "ADMIN" && parsed.data.vehicleId !== undefined
          ? parsed.data.vehicleId
          : existing.vehicleId;

      const updated = await prisma.$transaction(
        async (tx) => {
          await acquireBookingSlotLocks(tx, [
            `booking-slot:${newDateKey}:${existing.sessionType}`,
            ...(existing.sessionType !== "H_PRACTICE"
              ? [`booking-day-instructors:${newDateKey}`]
              : []),
          ]);

          const dayConflicts = await tx.booking.findMany({
            where: {
              id: { not: existing.id },
              scheduledDate: { gte: newDayStart, lt: newDayEnd },
              status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
            },
            select: {
              bookingCode: true,
              studentId: true,
              instructorId: true,
              vehicleId: true,
              startTime: true,
              endTime: true,
            },
          });

          const stuConflict = dayConflicts.find(
            (b) => b.studentId === existing.studentId && timesOverlap(newStart, newEnd, b.startTime, b.endTime)
          );
          if (stuConflict) {
            throw new Error(
              `CONFLICT:Student already has an active booking (${stuConflict.bookingCode}) overlapping this time.`
            );
          }

          if (existing.sessionType !== "H_PRACTICE") {
            const instConflict = dayConflicts.find(
              (b) =>
                b.instructorId === targetInstructorId &&
                (!existing.practiceSessionId || b.bookingCode !== existing.bookingCode) &&
                timesOverlap(newStart, newEnd, b.startTime, b.endTime)
            );
            if (instConflict) {
              throw new Error(
                `CONFLICT:Instructor is already booked (${instConflict.bookingCode} at ${instConflict.startTime}-${instConflict.endTime}).`
              );
            }

            if (targetVehicleId) {
              const vehConflict = dayConflicts.find(
                (b) => b.vehicleId === targetVehicleId && timesOverlap(newStart, newEnd, b.startTime, b.endTime)
              );
              if (vehConflict) {
                throw new Error(
                  `CONFLICT:Vehicle is already assigned to ${vehConflict.bookingCode} (${vehConflict.startTime}-${vehConflict.endTime}).`
                );
              }
            }
          }

          let newStatus: "CONFIRMED" | "WAITING" = "CONFIRMED";
          let newQueuePos: number | null = null;

          if (existing.sessionType === "H_PRACTICE") {
            const hCapSetting = await tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } });
            const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));

            const hBookings = await tx.booking.findMany({
              where: {
                id: { not: existing.id },
                sessionType: "H_PRACTICE",
                scheduledDate: { gte: newDayStart, lt: newDayEnd },
                status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
              },
              select: { status: true, startTime: true, endTime: true, queuePosition: true },
            });
            const activeH = hBookings.filter(
              (b) =>
                (b.status === "CONFIRMED" || b.status === "PENDING") &&
                timesOverlap(newStart, newEnd, b.startTime, b.endTime)
            );
            if (activeH.length >= hCapacity) {
              const waitingH = hBookings.filter(
                (b) => b.status === "WAITING" && timesOverlap(newStart, newEnd, b.startTime, b.endTime)
              );
              newStatus = "WAITING";
              newQueuePos = waitingH.reduce((m, b) => Math.max(m, b.queuePosition ?? 0), 0) + 1;
            }
          }

          const saved = await tx.booking.update({
            where: { id: existing.id },
            data: {
              rescheduledFromDate: existing.scheduledDate,
              rescheduledFromTime: `${existing.startTime}-${existing.endTime}`,
              scheduledDate: newDate,
              startTime: newStart,
              endTime: newEnd,
              instructorId: targetInstructorId,
              vehicleId: targetVehicleId,
              status: newStatus,
              dailyStatus: newStatus === "WAITING" ? "WAITING" : "SCHEDULED",
              dailyStatusUpdatedAt: new Date(),
              queuePosition: newQueuePos,
              notes: parsed.data.notes ?? existing.notes,
            },
          });

          await tx.bookingQueue.updateMany({
            where: { bookingId: existing.id, status: "WAITING" },
            data: { status: "CANCELLED" },
          });
          if (newStatus === "WAITING" && newQueuePos !== null) {
            await tx.bookingQueue.upsert({
              where: { bookingId: existing.id },
              update: {
                scheduledDate: newDate,
                startTime: newStart,
                position: newQueuePos,
                status: "WAITING",
              },
              create: {
                bookingId: existing.id,
                studentId: existing.studentId,
                practiceTypeId: existing.practiceTypeId,
                scheduledDate: newDate,
                startTime: newStart,
                position: newQueuePos,
                status: "WAITING",
              },
            });
          }

          return saved;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      ).catch((err: unknown) => {
        if (err instanceof Error && err.message.startsWith("CONFLICT:")) {
          return { conflictError: err.message.replace("CONFLICT:", "") };
        }
        throw err;
      });

      if ("conflictError" in updated) {
        return NextResponse.json({ error: updated.conflictError }, { status: 409 });
      }

      if (
        existing.sessionType === "H_PRACTICE" &&
        (existing.status === "CONFIRMED" || existing.status === "PENDING")
      ) {
        await promoteNextInHQueue(existing.scheduledDate, existing.startTime);
      }

      if (existing.student?.user?.id) {
        await dispatchNotification({
          userId: existing.student.user.id,
          title: `Booking Rescheduled: ${existing.bookingCode}`,
          message: `Your session has been rescheduled to ${parsed.data.scheduledDate} at ${newStart}-${newEnd} (${updated.status}).`,
          type: "BOOKING",
          linkUrl: "/student/bookings",
        });
      }

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "BOOKING_RESCHEDULED",
        entityType: "Booking",
        entityId: id,
        details: { scheduledDate: parsed.data.scheduledDate, startTime: newStart, endTime: newEnd },
      });

      return NextResponse.json({ booking: updated });
    }

    // Standard status / dailyStatus / instructor / vehicle / time update
    let nextStatus = parsed.data.status ?? existing.status;
    let nextDailyStatus = parsed.data.dailyStatus ?? existing.dailyStatus;

    if (parsed.data.status === "COMPLETED" && !parsed.data.dailyStatus) {
      nextDailyStatus = "COMPLETED";
    } else if (parsed.data.dailyStatus === "COMPLETED" && !parsed.data.status) {
      nextStatus = "COMPLETED";
    } else if (parsed.data.status === "CONFIRMED" && existing.status === "WAITING" && !parsed.data.dailyStatus) {
      nextDailyStatus = "SCHEDULED";
    } else if (
      (parsed.data.dailyStatus === "CALLED" || parsed.data.dailyStatus === "PRACTISING") &&
      existing.status === "WAITING" &&
      !parsed.data.status
    ) {
      nextStatus = "CONFIRMED";
    } else if (
      parsed.data.dailyStatus === "WAITING" &&
      existing.sessionType === "H_PRACTICE" &&
      !parsed.data.status
    ) {
      nextStatus = "WAITING";
    }

    const targetStart =
      session.role === "ADMIN" && parsed.data.startTime ? parsed.data.startTime : existing.startTime;
    const targetEnd =
      session.role === "ADMIN" && parsed.data.endTime ? parsed.data.endTime : existing.endTime;
    const targetInstructorId =
      session.role === "ADMIN" && parsed.data.instructorId
        ? parsed.data.instructorId
        : existing.instructorId;
    const targetVehicleId =
      (session.role === "ADMIN" || session.role === "INSTRUCTOR") && parsed.data.vehicleId !== undefined
        ? parsed.data.vehicleId
        : existing.vehicleId;

    const updated = await prisma.$transaction(
      async (tx) => {
        const existingDateKey = getIstDateKey(existing.scheduledDate);
        const { startUtc: existingDayStart, endUtc: existingDayEnd } =
          getIstDayBounds(existingDateKey);
        await acquireBookingSlotLocks(tx, [
          `booking-slot:${existingDateKey}:${existing.sessionType}`,
        ]);

        // Enforce single-track H-practice occupancy when starting PRACTISING or promoting from WAITING
        if (
          existing.sessionType === "H_PRACTICE" &&
          (nextDailyStatus === "PRACTISING" ||
            (nextStatus === "CONFIRMED" && existing.status === "WAITING"))
        ) {
          const hCapSetting = await tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } });
          const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));

          const activeH = await tx.booking.findMany({
            where: {
              id: { not: existing.id },
              sessionType: "H_PRACTICE",
              scheduledDate: { gte: existingDayStart, lt: existingDayEnd },
              status: { in: ["CONFIRMED", "PENDING"] },
              ...(nextDailyStatus === "PRACTISING"
                ? { dailyStatus: "PRACTISING" }
                : { dailyStatus: { not: "POSTPONED" } }),
            },
            select: { startTime: true, endTime: true },
          });
          const occupied = activeH.filter((b) =>
            timesOverlap(targetStart, targetEnd, b.startTime, b.endTime)
          ).length;

          if (occupied >= hCapacity) {
            throw new Error(
              "CONFLICT:H-practice track is currently occupied by another student. Complete or postpone the active session first."
            );
          }
        }

        // Check instructor & vehicle conflicts if instructor, vehicle, or time changed
        const timeChanged = targetStart !== existing.startTime || targetEnd !== existing.endTime;
        const instructorChanged = targetInstructorId !== existing.instructorId;
        const vehicleChanged = targetVehicleId !== existing.vehicleId;

        if (timeChanged || instructorChanged || vehicleChanged) {
          if (targetVehicleId) {
            const veh = await tx.vehicle.findUnique({ where: { id: targetVehicleId } });
            if (!veh || !veh.isActive || veh.status === "MAINTENANCE" || veh.status === "INACTIVE") {
              throw new Error("CONFLICT:Selected vehicle is inactive or under maintenance.");
            }
            if (
              session.role === "INSTRUCTOR" &&
              vehicleChanged &&
              veh.assignedInstructorId !== existing.instructorId
            ) {
              throw new Error("CONFLICT:Instructors can only assign their own assigned vehicles.");
            }
          }

          const sameDayBookings = await tx.booking.findMany({
            where: {
              id: { not: existing.id },
              scheduledDate: { gte: existingDayStart, lt: existingDayEnd },
              status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
            },
            select: {
              bookingCode: true,
              instructorId: true,
              vehicleId: true,
              startTime: true,
              endTime: true,
            },
          });

          if (instructorChanged || timeChanged) {
            const instConflict = sameDayBookings.find(
              (b) => b.instructorId === targetInstructorId && timesOverlap(targetStart, targetEnd, b.startTime, b.endTime)
            );
            if (instConflict) {
              throw new Error(
                `CONFLICT:Instructor has a conflicting booking (${instConflict.bookingCode} at ${instConflict.startTime}-${instConflict.endTime}).`
              );
            }
          }

          if ((vehicleChanged || timeChanged) && targetVehicleId) {
            const vehConflict = sameDayBookings.find(
              (b) => b.vehicleId === targetVehicleId && timesOverlap(targetStart, targetEnd, b.startTime, b.endTime)
            );
            if (vehConflict) {
              throw new Error(
                `CONFLICT:Vehicle is already booked for ${vehConflict.bookingCode} (${vehConflict.startTime}-${vehConflict.endTime}).`
              );
            }
          }
        }

        let nextQueuePos = existing.queuePosition;
        if (nextStatus === "CONFIRMED" || nextStatus === "CANCELLED" || nextStatus === "COMPLETED") {
          nextQueuePos = null;
        } else if (nextStatus === "WAITING" && existing.status !== "WAITING" && existing.sessionType === "H_PRACTICE") {
          const waitingList = await tx.booking.findMany({
            where: {
              id: { not: existing.id },
              sessionType: "H_PRACTICE",
              scheduledDate: { gte: existingDayStart, lt: existingDayEnd },
              status: "WAITING",
            },
            select: { queuePosition: true },
          });
          nextQueuePos = waitingList.reduce((m, b) => Math.max(m, b.queuePosition ?? 0), 0) + 1;
        }

        const saved = await tx.booking.update({
          where: { id },
          data: {
            ...(nextStatus !== existing.status ? { status: nextStatus } : {}),
            ...(nextDailyStatus !== existing.dailyStatus
              ? { dailyStatus: nextDailyStatus, dailyStatusUpdatedAt: new Date() }
              : {}),
            ...(nextStatus === "COMPLETED" && existing.status !== "COMPLETED"
              ? { completedAt: new Date() }
              : nextStatus !== "COMPLETED" && existing.status === "COMPLETED"
                ? { completedAt: null }
                : {}),
            ...(parsed.data.dailyStatusNote !== undefined
              ? { dailyStatusNote: parsed.data.dailyStatusNote }
              : {}),
            queuePosition: nextQueuePos,
            ...(instructorChanged ? { instructorId: targetInstructorId } : {}),
            ...(vehicleChanged ? { vehicleId: targetVehicleId } : {}),
            ...(timeChanged ? { startTime: targetStart, endTime: targetEnd } : {}),
            ...(parsed.data.location !== undefined ? { location: parsed.data.location?.trim() || null } : {}),
            ...(parsed.data.cancelledReason !== undefined ? { cancelledReason: parsed.data.cancelledReason } : {}),
            ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
          },
          include: {
            vehicle: { select: { registrationNumber: true } },
            instructor: { include: { user: { select: { id: true, fullName: true } } } },
          },
        });

        if (nextStatus === "COMPLETED" && nextDailyStatus !== "POSTPONED") {
          await syncCompletedBookingAttendanceTx(tx, {
            bookingId: id,
            actorUserId: session.userId,
          });
        }

        return saved;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    ).catch((err: unknown) => {
      if (err instanceof Error && err.message.startsWith("CONFLICT:")) {
        return { conflictError: err.message.replace("CONFLICT:", "") };
      }
      throw err;
    });

    if ("conflictError" in updated) {
      return NextResponse.json({ error: updated.conflictError }, { status: 409 });
    }

    // If an active H_PRACTICE slot was freed (COMPLETED, CANCELLED, or POSTPONED), promote next WAITING student
    if (
      existing.sessionType === "H_PRACTICE" &&
      (existing.status === "CONFIRMED" || existing.status === "PENDING") &&
      existing.dailyStatus !== "POSTPONED" &&
      (nextStatus === "COMPLETED" || nextStatus === "CANCELLED" || nextDailyStatus === "POSTPONED")
    ) {
      await promoteNextInHQueue(existing.scheduledDate, existing.startTime);
    }

    if (nextStatus === "CONFIRMED" && existing.status === "WAITING") {
      await prisma.bookingQueue.updateMany({
        where: { bookingId: id, status: "WAITING" },
        data: { status: "PROMOTED", promotedAt: new Date() },
      });
      await renumberHQueue(existing.scheduledDate, existing.startTime);
    }

    if (nextStatus === "CANCELLED") {
      await prisma.bookingQueue.updateMany({
        where: { bookingId: id, status: "WAITING" },
        data: { status: "CANCELLED" },
      });
      await renumberHQueue(existing.scheduledDate, existing.startTime);
    }

    // Dispatch relevant notifications
    const studentLabel = existing.student?.user?.fullName ?? existing.guestName ?? "Guest Visitor";
    if (existing.student?.user?.id) {
      if (nextDailyStatus !== existing.dailyStatus) {
        await dispatchNotification({
          userId: existing.student.user.id,
          title: `Session Update: ${nextDailyStatus}`,
          message: `${DAILY_STATUS_LABELS[nextDailyStatus] ?? nextDailyStatus}${
            parsed.data.dailyStatusNote ? ` — ${parsed.data.dailyStatusNote}` : ""
          } (${existing.bookingCode}).`,
          type: "BOOKING",
          linkUrl: "/student/bookings",
        });
      } else if (nextStatus !== existing.status) {
        await dispatchNotification({
          userId: existing.student.user.id,
          title: `Booking ${nextStatus}: ${existing.bookingCode}`,
          message:
            nextStatus === "COMPLETED"
              ? `Your ${existing.sessionType.replace("_", " ")} session (${existing.bookingCode}) has been marked completed.`
              : nextStatus === "CANCELLED"
                ? `Your booking ${existing.bookingCode} was cancelled.${parsed.data.cancelledReason ? ` Reason: ${parsed.data.cancelledReason}` : ""}`
                : `Your booking ${existing.bookingCode} status is now ${nextStatus}.`,
          type: "BOOKING",
          linkUrl: "/student/bookings",
        });
      }
    }

    if (targetInstructorId !== existing.instructorId) {
      await Promise.all([
        existing.student?.user?.id
          ? dispatchNotification({
              userId: existing.student.user.id,
              title: `Instructor Changed: ${updated.instructor.user.fullName}`,
              message: `Instructor ${updated.instructor.user.fullName} has been assigned to your session ${existing.bookingCode}.`,
              type: "ASSIGNMENT",
              linkUrl: "/student/bookings",
            })
          : Promise.resolve(),
        dispatchNotification({
          userId: updated.instructor.user.id,
          title: `Session Assigned: ${existing.bookingCode}`,
          message: `You have been assigned to ${studentLabel}'s ${existing.sessionType.replace("_", " ")} session (${existing.bookingCode}).`,
          type: "ASSIGNMENT",
          linkUrl: "/instructor/schedule",
        }),
      ]);
    }

    if (targetVehicleId && targetVehicleId !== existing.vehicleId && updated.vehicle && existing.student?.user?.id) {
      await dispatchNotification({
        userId: existing.student.user.id,
        title: `Vehicle Assigned: ${updated.vehicle.registrationNumber}`,
        message: `Vehicle ${updated.vehicle.registrationNumber} has been assigned to your session ${existing.bookingCode}.`,
        type: "ASSIGNMENT",
        linkUrl: "/student/tracking",
      });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "BOOKING_UPDATED",
      entityType: "Booking",
      entityId: id,
      details: parsed.data,
    });

    return NextResponse.json({ booking: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

async function promoteNextInHQueue(scheduledDate: Date, startTime: string) {
  const dateKey = getIstDateKey(scheduledDate);
  const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(dateKey);

  const nextInQueue = await prisma.booking.findFirst({
    where: {
      scheduledDate: { gte: dayStart, lt: dayEnd },
      startTime,
      sessionType: "H_PRACTICE",
      status: "WAITING",
    },
    orderBy: [{ queuePosition: "asc" }, { createdAt: "asc" }],
    include: { student: { include: { user: { select: { id: true } } } } },
  });

  if (nextInQueue) {
    const promoted = await prisma.$transaction(
      async (tx) => {
        await acquireBookingSlotLocks(tx, [`booking-slot:${dateKey}:H_PRACTICE`]);
        const hCapSetting = await tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } });
        const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
        const occupied = await tx.booking.count({
          where: {
            scheduledDate: { gte: dayStart, lt: dayEnd },
            startTime,
            sessionType: "H_PRACTICE",
            status: { in: ["CONFIRMED", "PENDING"] },
            dailyStatus: { not: "POSTPONED" },
          },
        });
        if (occupied >= hCapacity) {
          return false;
        }
        await tx.booking.update({
          where: { id: nextInQueue.id },
          data: {
            status: "CONFIRMED",
            dailyStatus: "CALLED",
            dailyStatusUpdatedAt: new Date(),
            queuePosition: null,
          },
        });
        await tx.bookingQueue.updateMany({
          where: { bookingId: nextInQueue.id, status: "WAITING" },
          data: { status: "PROMOTED", promotedAt: new Date() },
        });
        return true;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    if (!promoted) return;

    if (nextInQueue.student?.user?.id) {
      await dispatchNotification({
        userId: nextInQueue.student.user.id,
        title: "H-Practice Slot Ready — Your Turn!",
        message: `The H-practice track is now open for your ${nextInQueue.startTime} booking (${nextInQueue.bookingCode}). Please report to the track.`,
        type: "BOOKING",
        linkUrl: "/student/bookings",
      });
    }

    await renumberHQueue(scheduledDate, startTime);
  }
}

async function renumberHQueue(scheduledDate: Date, startTime: string) {
  const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(getIstDateKey(scheduledDate));
  const remaining = await prisma.booking.findMany({
    where: {
      scheduledDate: { gte: dayStart, lt: dayEnd },
      startTime,
      sessionType: "H_PRACTICE",
      status: "WAITING",
    },
    orderBy: [{ queuePosition: "asc" }, { createdAt: "asc" }],
    include: { student: { include: { user: { select: { id: true } } } } },
  });

  for (let idx = 0; idx < remaining.length; idx++) {
    const pos = idx + 1;
    const item = remaining[idx];
    if (item.queuePosition !== pos) {
      await prisma.$transaction(async (tx) => {
        await tx.booking.update({
          where: { id: item.id },
          data: { queuePosition: pos },
        });
        await tx.bookingQueue.updateMany({
          where: { bookingId: item.id, status: "WAITING" },
          data: { position: pos },
        });
      });
      if (item.student?.user?.id) {
        await dispatchNotification({
          userId: item.student.user.id,
          title: `H-Practice Queue Updated: #${pos}`,
          message: `You moved up in the H-practice queue for ${item.startTime}. Your new position is #${pos}.`,
          type: "BOOKING",
          linkUrl: "/student/bookings",
        });
      }
    }
  }
}
