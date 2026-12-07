import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { syncCompletedBookingAttendanceTx } from "@/lib/attendance-service";

const updateTaskSchema = z.object({
  source: z.enum(["DUTY", "BOOKING"]),
  status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
  notes: z.string().max(300).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["INSTRUCTOR", "ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateTaskSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task status payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { source, status, notes } = parsed.data;
    const now = new Date();

    if (source === "DUTY") {
      const existing = await prisma.practiceSession.findUnique({
        where: { id },
        select: {
          id: true,
          instructorId: true,
          isOperationalDuty: true,
          sessionCode: true,
          completedAt: true,
        },
      });
      if (!existing || !existing.isOperationalDuty) {
        return NextResponse.json({ error: "Operational duty not found." }, { status: 404 });
      }
      if (
        session.role === "INSTRUCTOR" &&
        existing.instructorId !== session.instructorProfile?.id
      ) {
        return NextResponse.json(
          { error: "You are not authorized to modify another instructor's duty." },
          { status: 403 }
        );
      }

      const bookingStatus =
        status === "COMPLETED"
          ? "COMPLETED"
          : status === "CANCELLED"
            ? "CANCELLED"
            : "CONFIRMED";

      const updated = await prisma.practiceSession.update({
        where: { id },
        data: {
          taskStatus: status,
          status: bookingStatus,
          completedAt: status === "COMPLETED" ? existing.completedAt ?? now : null,
          ...(notes !== undefined ? { notes } : {}),
        },
        select: {
          id: true,
          taskStatus: true,
          completedAt: true,
          notes: true,
        },
      });

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "INSTRUCTOR_TASK_STATUS_UPDATED",
        entityType: "PracticeSession",
        entityId: id,
        details: { source, status, sessionCode: existing.sessionCode },
      });

      return NextResponse.json({ task: updated });
    }

    // source === "BOOKING"
    const existing = await prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        instructorId: true,
        sessionType: true,
        bookingCode: true,
        completedAt: true,
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Scheduled session not found." }, { status: 404 });
    }
    if (
      session.role === "INSTRUCTOR" &&
      existing.instructorId !== session.instructorProfile?.id
    ) {
      return NextResponse.json(
        { error: "You are not authorized to modify another instructor's session." },
        { status: 403 }
      );
    }

    const nextBookingStatus =
      status === "COMPLETED"
        ? "COMPLETED"
        : status === "CANCELLED"
          ? "CANCELLED"
          : "CONFIRMED";

    const nextDailyStatus =
      status === "COMPLETED"
        ? "COMPLETED"
        : status === "IN_PROGRESS"
          ? "PRACTISING"
          : status === "CANCELLED"
            ? "POSTPONED"
            : "SCHEDULED";

    const updated = await prisma.$transaction(
      async (tx) => {
        const saved = await tx.booking.update({
          where: { id },
          data: {
            status: nextBookingStatus,
            dailyStatus: nextDailyStatus,
            dailyStatusUpdatedAt: now,
            completedAt: status === "COMPLETED" ? existing.completedAt ?? now : null,
            ...(existing.sessionType === "H_PRACTICE" && status === "COMPLETED"
              ? { hQueueStatus: "COMPLETED" }
              : existing.sessionType === "H_PRACTICE" && status === "IN_PROGRESS"
                ? { hQueueStatus: "PRACTISING" }
                : {}),
            ...(notes !== undefined ? { dailyStatusNote: notes } : {}),
          },
          select: {
            id: true,
            status: true,
            dailyStatus: true,
            completedAt: true,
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

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "INSTRUCTOR_TASK_STATUS_UPDATED",
      entityType: "Booking",
      entityId: id,
      details: { source, status, bookingCode: existing.bookingCode },
    });

    return NextResponse.json({ task: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
