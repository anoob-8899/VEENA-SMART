import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { syncCompletedBookingAttendanceTx } from "@/lib/attendance-service";
import { getIstDateKey, getIstDayBounds } from "@/lib/timezone";

const updateHQueueSchema = z.object({
  source: z.enum(["BOOKING", "DUTY_STUDENT"]),
  status: z.enum([
    "EXPECTED",
    "ARRIVED",
    "WAITING",
    "PRACTISING",
    "COMPLETED",
    "ABSENT",
  ]),
  notes: z.string().max(250).nullable().optional(),
});

const ACTIVE_STATUSES = new Set(["ARRIVED", "WAITING", "PRACTISING", "COMPLETED"]);

async function nextPersistentQueueNumber(
  tx: Prisma.TransactionClient,
  instructorId: string,
  scheduledDate: Date
): Promise<number> {
  const dateKey = getIstDateKey(scheduledDate);
  const { startUtc, endUtc } = getIstDayBounds(dateKey);

  const [dutyMax, bookingMax] = await Promise.all([
    tx.practiceSessionStudent.aggregate({
      where: {
        practiceSession: {
          instructorId,
          isOperationalDuty: true,
          scheduledDate: { gte: startUtc, lt: endUtc },
        },
        queueNumber: { not: null },
      },
      _max: { queueNumber: true },
    }),
    tx.booking.aggregate({
      where: {
        instructorId,
        sessionType: "H_PRACTICE",
        scheduledDate: { gte: startUtc, lt: endUtc },
        queuePosition: { not: null },
      },
      _max: { queuePosition: true },
    }),
  ]);

  return Math.max(dutyMax._max.queueNumber ?? 0, bookingMax._max.queuePosition ?? 0) + 1;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["INSTRUCTOR", "ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateHQueueSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid H-queue status payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { source, status, notes } = parsed.data;
    const now = new Date();

    if (source === "DUTY_STUDENT") {
      const existing = await prisma.practiceSessionStudent.findUnique({
        where: { id },
        include: {
          practiceSession: {
            select: { id: true, instructorId: true, sessionCode: true, scheduledDate: true },
          },
          student: {
            select: { id: true, assignedInstructorId: true, studentCode: true },
          },
        },
      });

      if (!existing) {
        return NextResponse.json({ error: "Queue entry not found." }, { status: 404 });
      }

      if (session.role === "INSTRUCTOR") {
        const instId = session.instructorProfile?.id;
        if (
          !instId ||
          existing.practiceSession.instructorId !== instId ||
          existing.student.assignedInstructorId !== instId
        ) {
          return NextResponse.json(
            { error: "You can only update H-queue statuses for your assigned students." },
            { status: 403 }
          );
        }
      }

      const updated = await prisma.$transaction(
        async (tx) => {
          const fresh = await tx.practiceSessionStudent.findUnique({
            where: { id },
            select: { queueNumber: true, actualArrivalAt: true, completedAt: true },
          });
          if (!fresh) return null;

          let nextQueueNumber = fresh.queueNumber;
          if (ACTIVE_STATUSES.has(status)) {
            if (nextQueueNumber === null) {
              nextQueueNumber = await nextPersistentQueueNumber(
                tx,
                existing.practiceSession.instructorId,
                existing.practiceSession.scheduledDate
              );
            }
          } else {
            nextQueueNumber = null;
          }

          const nextArrivalAt =
            status === "EXPECTED"
              ? null
              : status === "ARRIVED"
                ? fresh.actualArrivalAt ?? now
                : fresh.actualArrivalAt;

          const nextCompletedAt =
            status === "COMPLETED" ? fresh.completedAt ?? now : null;

          return tx.practiceSessionStudent.update({
            where: { id },
            data: {
              hQueueStatus: status,
              queueNumber: nextQueueNumber,
              actualArrivalAt: nextArrivalAt,
              completedAt: nextCompletedAt,
              ...(notes !== undefined ? { notes } : {}),
            },
            select: {
              id: true,
              queueNumber: true,
              hQueueStatus: true,
              actualArrivalAt: true,
              completedAt: true,
              notes: true,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );

      if (!updated) {
        return NextResponse.json({ error: "Queue entry not found." }, { status: 404 });
      }

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "H_QUEUE_STATUS_UPDATED",
        entityType: "PracticeSessionStudent",
        entityId: id,
        details: {
          source,
          status,
          queueNumber: updated.queueNumber,
          studentCode: existing.student.studentCode,
          sessionCode: existing.practiceSession.sessionCode,
        },
      });

      return NextResponse.json({ entry: updated });
    }

    // source === "BOOKING"
    const existing = await prisma.booking.findUnique({
      where: { id },
      include: {
        student: {
          select: { id: true, assignedInstructorId: true, studentCode: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Queue booking not found." }, { status: 404 });
    }
    if (existing.sessionType !== "H_PRACTICE" && existing.sessionType !== "MOCK_TEST") {
      return NextResponse.json(
        { error: "Only H-ground practice or test bookings can be updated in the H queue." },
        { status: 400 }
      );
    }

    if (session.role === "INSTRUCTOR") {
      const instId = session.instructorProfile?.id;
      if (
        !instId ||
        existing.instructorId !== instId ||
        !existing.student ||
        existing.student.assignedInstructorId !== instId
      ) {
        return NextResponse.json(
          { error: "You can only update H-queue statuses for your assigned students." },
          { status: 403 }
        );
      }
    }

    const mappedBookingStatus =
      status === "COMPLETED"
        ? "COMPLETED"
        : status === "WAITING"
          ? "WAITING"
          : "CONFIRMED";

    const mappedDailyStatus =
      status === "COMPLETED"
        ? "COMPLETED"
        : status === "PRACTISING"
          ? "PRACTISING"
          : status === "WAITING"
            ? "WAITING"
            : status === "ABSENT"
              ? "POSTPONED"
              : "SCHEDULED";

    const updated = await prisma.$transaction(
      async (tx) => {
        const fresh = await tx.booking.findUnique({
          where: { id },
          select: { queuePosition: true, actualArrivalAt: true, completedAt: true },
        });
        if (!fresh) return null;

        let nextQueuePos = fresh.queuePosition;
        if (ACTIVE_STATUSES.has(status)) {
          if (nextQueuePos === null) {
            nextQueuePos = await nextPersistentQueueNumber(
              tx,
              existing.instructorId,
              existing.scheduledDate
            );
          }
        } else {
          nextQueuePos = null;
        }

        const nextArrivalAt =
          status === "EXPECTED"
            ? null
            : status === "ARRIVED"
              ? fresh.actualArrivalAt ?? now
              : fresh.actualArrivalAt;

        const nextCompletedAt =
          status === "COMPLETED" ? fresh.completedAt ?? now : null;

        const saved = await tx.booking.update({
          where: { id },
          data: {
            hQueueStatus: status,
            queuePosition: nextQueuePos,
            actualArrivalAt: nextArrivalAt,
            completedAt: nextCompletedAt,
            status: mappedBookingStatus,
            dailyStatus: mappedDailyStatus,
            dailyStatusUpdatedAt: now,
            ...(notes !== undefined ? { dailyStatusNote: notes } : {}),
          },
          select: {
            id: true,
            queuePosition: true,
            hQueueStatus: true,
            actualArrivalAt: true,
            completedAt: true,
            status: true,
            dailyStatus: true,
            dailyStatusNote: true,
          },
        });

        if (status === "COMPLETED") {
          await syncCompletedBookingAttendanceTx(tx, {
            bookingId: id,
            actorUserId: session.userId,
          });
        }

        return saved;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    if (!updated) {
      return NextResponse.json({ error: "Queue booking not found." }, { status: 404 });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "H_QUEUE_STATUS_UPDATED",
      entityType: "Booking",
      entityId: id,
      details: {
        source,
        status,
        queuePosition: updated.queuePosition,
        bookingCode: existing.bookingCode,
        studentCode: existing.student?.studentCode ?? "GUEST",
      },
    });

    return NextResponse.json({ entry: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
