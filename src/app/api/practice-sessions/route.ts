import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { ACTIVITY_TYPE_META, type InstructorActivityTypeValue } from "@/lib/portal/instructor-schedule";
import { findOperationalDutyConflict } from "@/lib/portal/duty-conflicts";
import { getIstDayBounds, parseIstDate } from "@/lib/timezone";

const ACTIVITY_TYPE_ENUM = z.enum([
  "FOUR_WHEELER_ROAD_PRACTICE",
  "TWO_WHEELER_ROAD_PRACTICE",
  "H_GROUND_PRACTICE",
  "H_TEST_ASSISTANCE",
  "TWO_WHEELER_GROUND_PRACTICE",
  "DRIVING_TEST_ASSISTANCE",
  "STUDENT_TRAINING_SESSION",
  "OTHER_DUTY",
]);

const DUTY_TASK_STATUS_ENUM = z.enum([
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

const createPracticeSessionSchema = z.object({
  practiceTypeId: z.string().optional(),
  instructorId: z.string(),
  vehicleId: z.string().nullable().optional(),
  scheduledDate: z.string(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  capacity: z.number().int().min(1).max(30).optional(),
  notes: z.string().max(400).nullable().optional(),
  isOperationalDuty: z.boolean().optional(),
  activityType: ACTIVITY_TYPE_ENUM.optional(),
  title: z.string().max(120).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  taskStatus: DUTY_TASK_STATUS_ENUM.optional(),
  studentIds: z.array(z.string()).max(30).optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const url = new URL(req.url);
    const includeDuties = url.searchParams.get("includeDuties") === "1";
    const dateParam = url.searchParams.get("date") ?? "";
    const instructorIdParam = url.searchParams.get("instructorId") ?? "";
    const activityTypeParam = url.searchParams.get("activityType") ?? "";
    const taskStatusParam = url.searchParams.get("taskStatus") ?? "";

    const whereScope: Record<string, unknown> = {};

    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({
        where: { userId: session.userId },
        select: { id: true },
      });
      if (!inst) return NextResponse.json({ practiceSessions: [] });
      whereScope.instructorId = inst.id;
      if (!includeDuties) {
        whereScope.isOperationalDuty = false;
        whereScope.practiceTypeId = { not: null };
      }
    } else if (session.role === "STUDENT" || !includeDuties) {
      // Keep bookable slot listings clean by excluding admin-only operational duties
      whereScope.isOperationalDuty = false;
      whereScope.practiceTypeId = { not: null };
    }

    if (session.role === "ADMIN" && includeDuties) {
      whereScope.isOperationalDuty = true;
      if (instructorIdParam) whereScope.instructorId = instructorIdParam;
      if (activityTypeParam) whereScope.activityType = activityTypeParam;
      if (taskStatusParam) whereScope.taskStatus = taskStatusParam;
      if (dateParam) {
        const bounds = getIstDayBounds(dateParam);
        whereScope.scheduledDate = { gte: bounds.startUtc, lt: bounds.endUtc };
      }
    }

    const practiceSessions = await prisma.practiceSession.findMany({
      where: whereScope,
      include: {
        practiceType: true,
        instructor: { include: { user: { select: { fullName: true } } } },
        vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
        bookings: {
          where: { status: { in: ["CONFIRMED", "PENDING", "WAITING"] } },
          select: { id: true, status: true },
        },
        dutyStudents: {
          orderBy: [{ queueNumber: "asc" }, { createdAt: "asc" }],
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                assignedInstructorId: true,
                user: { select: { fullName: true, phone: true, avatarUrl: true } },
              },
            },
          },
        },
        _count: { select: { bookings: true } },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
    });

    return NextResponse.json({ practiceSessions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = createPracticeSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid practice session payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (toMinutes(data.endTime) <= toMinutes(data.startTime)) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400 }
      );
    }

    const dateObj = parseIstDate(data.scheduledDate);
    if (!dateObj) {
      return NextResponse.json({ error: "Invalid scheduledDate" }, { status: 400 });
    }

    const instructor = await prisma.instructorProfile.findUnique({
      where: { id: data.instructorId },
      select: { id: true, isActive: true },
    });
    if (!instructor || !instructor.isActive) {
      return NextResponse.json({ error: "Instructor not found or inactive." }, { status: 404 });
    }

    const isOperationalDuty = Boolean(data.isOperationalDuty || data.activityType);

    if (isOperationalDuty) {
      const activityType = (data.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue;
      const title = data.title?.trim() || ACTIVITY_TYPE_META[activityType].label;
      const taskStatus = data.taskStatus ?? "SCHEDULED";
      const uniqueStudentIds = Array.from(new Set((data.studentIds ?? []).filter(Boolean)));

      if (taskStatus !== "CANCELLED") {
        const conflictMsg = await findOperationalDutyConflict({
          instructorId: data.instructorId,
          vehicleId: data.vehicleId || null,
          scheduledDate: dateObj,
          startTime: data.startTime,
          endTime: data.endTime,
        });
        if (conflictMsg) {
          return NextResponse.json({ error: conflictMsg }, { status: 409 });
        }
      }

      if (uniqueStudentIds.length > 0) {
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

      const bookingStatus =
        taskStatus === "COMPLETED"
          ? "COMPLETED"
          : taskStatus === "CANCELLED"
            ? "CANCELLED"
            : "CONFIRMED";

      const practiceSession = await prisma.practiceSession.create({
        data: {
          sessionCode: generateShortCode("DUTY"),
          instructorId: data.instructorId,
          vehicleId: data.vehicleId || null,
          scheduledDate: dateObj,
          startTime: data.startTime,
          endTime: data.endTime,
          capacity: Math.max(1, data.capacity ?? Math.max(1, uniqueStudentIds.length)),
          status: bookingStatus,
          isOperationalDuty: true,
          activityType,
          title,
          location: data.location?.trim() || null,
          taskStatus,
          completedAt: taskStatus === "COMPLETED" ? new Date() : null,
          notes: data.notes?.trim() || null,
          ...(uniqueStudentIds.length > 0
            ? {
                dutyStudents: {
                  create: uniqueStudentIds.map((studentId) => ({
                    studentId,
                    queueNumber: null,
                    hQueueStatus: "EXPECTED",
                  })),
                },
              }
            : {}),
        },
        include: {
          instructor: { include: { user: { select: { fullName: true } } } },
          vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
          dutyStudents: {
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

      await recordAuditLog({
        actorId: session.userId,
        actorRole: session.role,
        action: "INSTRUCTOR_DUTY_CREATED",
        entityType: "PracticeSession",
        entityId: practiceSession.id,
        details: {
          sessionCode: practiceSession.sessionCode,
          activityType,
          instructorId: data.instructorId,
          studentCount: uniqueStudentIds.length,
        },
      });

      return NextResponse.json({ practiceSession }, { status: 201 });
    }

    // Legacy bookable practice session path
    if (!data.practiceTypeId) {
      return NextResponse.json(
        { error: "practiceTypeId is required for bookable practice sessions." },
        { status: 400 }
      );
    }

    const practiceType = await prisma.practiceType.findUnique({
      where: { id: data.practiceTypeId },
    });
    if (!practiceType) {
      return NextResponse.json({ error: "Practice type not found." }, { status: 404 });
    }

    const practiceSession = await prisma.practiceSession.create({
      data: {
        sessionCode: generateShortCode("PS"),
        practiceTypeId: practiceType.id,
        instructorId: data.instructorId,
        vehicleId: data.vehicleId ?? null,
        scheduledDate: dateObj,
        startTime: data.startTime,
        endTime: data.endTime,
        capacity: data.capacity ?? practiceType.maxCapacity,
        notes: data.notes ?? null,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PRACTICE_SESSION_CREATED",
      entityType: "PracticeSession",
      entityId: practiceSession.id,
      details: { sessionCode: practiceSession.sessionCode, practiceTypeId: practiceType.id },
    });

    return NextResponse.json({ practiceSession }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
