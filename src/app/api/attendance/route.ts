import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const attendanceSchema = z.object({
  bookingId: z.string().optional(),
  studentId: z.string(),
  instructorId: z.string().optional(),
  date: z.string(),
  status: z.enum(["PRESENT", "ABSENT", "LATE"]),
  acknowledgement: z.string().optional(),
  correctionNote: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const url = new URL(req.url);
    const instructorId = url.searchParams.get("instructorId") ?? "";
    const studentId = url.searchParams.get("studentId") ?? "";

    let scope: Record<string, unknown> = {};
    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({ where: { userId: session.userId } });
      if (!inst) return NextResponse.json({ records: [] });
      if (studentId) {
        const stu = await prisma.studentProfile.findUnique({
          where: { id: studentId },
          select: { assignedInstructorId: true },
        });
        if (!stu || stu.assignedInstructorId !== inst.id) {
          return NextResponse.json(
            { error: "You can only view attendance for your assigned students." },
            { status: 403 }
          );
        }
      }
      scope = { instructorId: inst.id };
    } else if (session.role === "STUDENT") {
      const stu = await prisma.studentProfile.findUnique({ where: { userId: session.userId } });
      if (!stu) return NextResponse.json({ records: [] });
      scope = { studentId: stu.id };
    }

    const records = await prisma.attendanceRecord.findMany({
      where: {
        ...scope,
        ...(instructorId && session.role === "ADMIN" ? { instructorId } : {}),
        ...(studentId && session.role !== "STUDENT" ? { studentId } : {}),
      },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        instructor: { include: { user: { select: { fullName: true } } } },
        booking: { select: { bookingCode: true, sessionType: true, startTime: true } },
        markedBy: { select: { fullName: true, role: true } },
        correctedBy: { select: { fullName: true, role: true } },
      },
      orderBy: { date: "desc" },
    });

    return NextResponse.json({ records });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
    const body = await req.json();
    const parsed = attendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid attendance payload" }, { status: 400 });
    }

    let instructorId = parsed.data.instructorId;
    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({ where: { userId: session.userId } });
      if (!inst) return NextResponse.json({ error: "Instructor profile missing" }, { status: 403 });
      instructorId = inst.id;
    }

    if (!instructorId) {
      return NextResponse.json({ error: "instructorId is required" }, { status: 400 });
    }
    if (session.role === "ADMIN") {
      const instExists = await prisma.instructorProfile.findUnique({
        where: { id: instructorId },
        select: { id: true },
      });
      if (!instExists) {
        return NextResponse.json({ error: "Selected instructor was not found." }, { status: 404 });
      }
    }

    const dateObj = new Date(parsed.data.date);
    if (Number.isNaN(dateObj.getTime())) {
      return NextResponse.json({ error: "Invalid attendance date" }, { status: 400 });
    }
    dateObj.setHours(0, 0, 0, 0);

    if (parsed.data.bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: parsed.data.bookingId },
        select: { instructorId: true, studentId: true },
      });
      if (!booking) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
      }
      if (booking.studentId !== parsed.data.studentId) {
        return NextResponse.json(
          { error: "Booking does not belong to the specified student." },
          { status: 400 }
        );
      }
      if (session.role === "INSTRUCTOR" && booking.instructorId !== instructorId) {
        return NextResponse.json(
          { error: "Instructors can only mark attendance for their own assigned sessions." },
          { status: 403 }
        );
      }

      const existing = await prisma.attendanceRecord.findUnique({
        where: { bookingId: parsed.data.bookingId },
      });

      if (existing) {
        const corrected = await prisma.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            status: parsed.data.status,
            acknowledgement: parsed.data.acknowledgement ?? existing.acknowledgement,
            correctionNote: parsed.data.correctionNote ?? "Attendance updated",
            correctedById: session.userId,
            correctedAt: new Date(),
          },
        });

        await recordAuditLog({
          actorId: session.userId,
          actorRole: session.role,
          action: "ATTENDANCE_CORRECTED",
          entityType: "AttendanceRecord",
          entityId: corrected.id,
          details: { previousStatus: existing.status, newStatus: parsed.data.status, note: parsed.data.correctionNote },
        });

        return NextResponse.json({ record: corrected });
      }
    } else {
      const student = await prisma.studentProfile.findUnique({
        where: { id: parsed.data.studentId },
        select: { id: true, assignedInstructorId: true },
      });
      if (!student) {
        return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
      }
      if (session.role === "INSTRUCTOR" && student.assignedInstructorId !== instructorId) {
        return NextResponse.json(
          { error: "Instructors can only mark attendance for their own assigned students." },
          { status: 403 }
        );
      }

      const duplicateDayRecord = await prisma.attendanceRecord.findFirst({
        where: {
          studentId: parsed.data.studentId,
          date: dateObj,
          bookingId: null,
        },
        select: { id: true },
      });
      if (duplicateDayRecord) {
        return NextResponse.json(
          { error: "General attendance has already been marked for this student on this date." },
          { status: 409 }
        );
      }
    }

    const record = await prisma.attendanceRecord.create({
      data: {
        bookingId: parsed.data.bookingId ?? null,
        studentId: parsed.data.studentId,
        instructorId,
        date: dateObj,
        status: parsed.data.status,
        acknowledgement: parsed.data.acknowledgement ?? null,
        markedById: session.userId,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ATTENDANCE_MARKED",
      entityType: "AttendanceRecord",
      entityId: record.id,
      details: { studentId: parsed.data.studentId, status: parsed.data.status },
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const correctAttendanceSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PRESENT", "ABSENT", "LATE"]),
  correctionNote: z.string().trim().min(2, "Correction reason must be at least 2 characters.").max(300),
  acknowledgement: z.string().max(120).nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
    const body = await req.json();
    const parsed = correctAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid attendance correction payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.attendanceRecord.findUnique({
      where: { id: parsed.data.id },
      include: {
        booking: { select: { instructorId: true } },
        student: { select: { assignedInstructorId: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
    }

    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({
        where: { userId: session.userId },
        select: { id: true },
      });
      if (!inst) {
        return NextResponse.json({ error: "Instructor profile missing" }, { status: 403 });
      }
      const ownsRecord =
        existing.instructorId === inst.id ||
        existing.booking?.instructorId === inst.id ||
        existing.student.assignedInstructorId === inst.id;
      if (!ownsRecord) {
        return NextResponse.json(
          { error: "Instructors can only correct attendance for their own assigned sessions or students." },
          { status: 403 }
        );
      }
    }

    const corrected = await prisma.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status,
        correctionNote: parsed.data.correctionNote,
        ...(parsed.data.acknowledgement !== undefined
          ? { acknowledgement: parsed.data.acknowledgement?.trim() || null }
          : {}),
        correctedById: session.userId,
        correctedAt: new Date(),
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ATTENDANCE_CORRECTED",
      entityType: "AttendanceRecord",
      entityId: corrected.id,
      details: {
        previousStatus: existing.status,
        newStatus: parsed.data.status,
        note: parsed.data.correctionNote,
      },
    });

    return NextResponse.json({ record: corrected });
  } catch (err) {
    return handleApiError(err);
  }
}
