import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { ACTIVITY_TYPE_META, type InstructorActivityTypeValue } from "@/lib/portal/instructor-schedule";
import { findOperationalDutyConflict } from "@/lib/portal/duty-conflicts";
import { parseIstDate } from "@/lib/timezone";

const updateDutySchema = z.object({
  instructorId: z.string().optional(),
  vehicleId: z.string().nullable().optional(),
  scheduledDate: z.string().optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM").optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM").optional(),
  activityType: z
    .enum([
      "FOUR_WHEELER_ROAD_PRACTICE",
      "TWO_WHEELER_ROAD_PRACTICE",
      "H_GROUND_PRACTICE",
      "H_TEST_ASSISTANCE",
      "TWO_WHEELER_GROUND_PRACTICE",
      "DRIVING_TEST_ASSISTANCE",
      "STUDENT_TRAINING_SESSION",
      "OTHER_DUTY",
    ])
    .optional(),
  title: z.string().max(120).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  notes: z.string().max(400).nullable().optional(),
  taskStatus: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
  studentIds: z.array(z.string()).max(30).optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateDutySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid duty update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.practiceSession.findUnique({
      where: { id },
      include: { dutyStudents: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Practice session / duty not found." }, { status: 404 });
    }

    const data = parsed.data;
    const nextStart = data.startTime ?? existing.startTime;
    const nextEnd = data.endTime ?? existing.endTime;
    if (toMinutes(nextEnd) <= toMinutes(nextStart)) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400 }
      );
    }

    let nextDate = existing.scheduledDate;
    if (data.scheduledDate) {
      const parsedDate = parseIstDate(data.scheduledDate);
      if (!parsedDate) {
        return NextResponse.json({ error: "Invalid scheduledDate" }, { status: 400 });
      }
      nextDate = parsedDate;
    }

    if (data.instructorId) {
      const inst = await prisma.instructorProfile.findUnique({
        where: { id: data.instructorId },
        select: { id: true, isActive: true },
      });
      if (!inst || !inst.isActive) {
        return NextResponse.json({ error: "Selected instructor is inactive or missing." }, { status: 404 });
      }
    }

    const uniqueStudentIds =
      data.studentIds !== undefined
        ? Array.from(new Set(data.studentIds.filter(Boolean)))
        : undefined;

    if (uniqueStudentIds && uniqueStudentIds.length > 0) {
      const validCount = await prisma.studentProfile.count({
        where: { id: { in: uniqueStudentIds } },
      });
      if (validCount !== uniqueStudentIds.length) {
        return NextResponse.json(
          { error: "One or more selected students were not found." },
          { status: 404 }
        );
      }
    }

    const nextInstructorId = data.instructorId ?? existing.instructorId;
    const nextVehicleId =
      data.vehicleId !== undefined ? data.vehicleId || null : existing.vehicleId;
    const nextActivityType = (data.activityType ?? existing.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue;
    const nextTaskStatus = data.taskStatus ?? existing.taskStatus;

    if (existing.isOperationalDuty && nextTaskStatus !== "CANCELLED") {
      const conflictMsg = await findOperationalDutyConflict({
        excludeSessionId: id,
        instructorId: nextInstructorId,
        vehicleId: nextVehicleId,
        scheduledDate: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
      });
      if (conflictMsg) {
        return NextResponse.json({ error: conflictMsg }, { status: 409 });
      }
    }
    const nextBookingStatus =
      nextTaskStatus === "COMPLETED"
        ? "COMPLETED"
        : nextTaskStatus === "CANCELLED"
          ? "CANCELLED"
          : "CONFIRMED";

    const nextTitle =
      data.title !== undefined
        ? data.title?.trim() || ACTIVITY_TYPE_META[nextActivityType].label
        : data.activityType && existing.title === ACTIVITY_TYPE_META[(existing.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue].label
          ? ACTIVITY_TYPE_META[nextActivityType].label
          : existing.title;

    const updated = await prisma.$transaction(async (tx) => {
      if (uniqueStudentIds !== undefined) {
        const existingByStudentId = new Map(
          existing.dutyStudents.map((ds) => [ds.studentId, ds])
        );
        const keepSet = new Set(uniqueStudentIds);

        const toRemoveIds = existing.dutyStudents
          .filter((ds) => !keepSet.has(ds.studentId))
          .map((ds) => ds.id);
        if (toRemoveIds.length > 0) {
          await tx.practiceSessionStudent.deleteMany({
            where: { id: { in: toRemoveIds } },
          });
        }

        for (let idx = 0; idx < uniqueStudentIds.length; idx++) {
          const studentId = uniqueStudentIds[idx];
          const existingRow = existingByStudentId.get(studentId);
          if (!existingRow) {
            await tx.practiceSessionStudent.create({
              data: {
                practiceSessionId: id,
                studentId,
                queueNumber: null,
                hQueueStatus: "EXPECTED",
              },
            });
          }
        }
      }

      return tx.practiceSession.update({
        where: { id },
        data: {
          ...(data.instructorId ? { instructorId: data.instructorId } : {}),
          ...(data.vehicleId !== undefined ? { vehicleId: data.vehicleId || null } : {}),
          scheduledDate: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          ...(data.activityType ? { activityType: nextActivityType } : {}),
          ...(nextTitle !== undefined ? { title: nextTitle } : {}),
          ...(data.location !== undefined ? { location: data.location?.trim() || null } : {}),
          ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
          ...(data.taskStatus
            ? {
                taskStatus: nextTaskStatus,
                status: nextBookingStatus,
                completedAt:
                  nextTaskStatus === "COMPLETED"
                    ? existing.completedAt ?? new Date()
                    : null,
              }
            : {}),
        },
        include: {
          instructor: { include: { user: { select: { fullName: true } } } },
          vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
          dutyStudents: {
            orderBy: [{ queueNumber: "asc" }, { createdAt: "asc" }],
            include: {
              student: {
                select: {
                  id: true,
                  studentCode: true,
                  user: { select: { fullName: true, phone: true, avatarUrl: true } },
                },
              },
            },
          },
        },
      });
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "INSTRUCTOR_DUTY_UPDATED",
      entityType: "PracticeSession",
      entityId: id,
      details: data,
    });

    return NextResponse.json({ practiceSession: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;

    const existing = await prisma.practiceSession.findUnique({
      where: { id },
      select: { id: true, isOperationalDuty: true, sessionCode: true },
    });
    if (!existing || !existing.isOperationalDuty) {
      return NextResponse.json({ error: "Operational duty not found." }, { status: 404 });
    }

    await prisma.practiceSession.delete({ where: { id } });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "INSTRUCTOR_DUTY_DELETED",
      entityType: "PracticeSession",
      entityId: id,
      details: { sessionCode: existing.sessionCode },
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
