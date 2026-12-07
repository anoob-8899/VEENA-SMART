import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  AttendanceServiceError,
  correctStudentAttendanceTx,
  getAggregatedAttendanceCounts,
  getStudentAttendanceCardPayload,
  markStudentAttendanceTx,
} from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";
import type { AttendanceCardDirectoryItem } from "@/lib/portal/attendance";

const markAttendanceSchema = z.object({
  bookingId: z.string().min(1).optional(),
  studentId: z.string().min(1),
  instructorId: z.string().min(1).optional(),
  classNumber: z.number().int().positive().optional(),
  vehicleCategory: z.enum(["TWO_WHEELER", "LMV", "HEAVY"]).optional(),
  date: z.string().min(1),
  status: z.enum(["PRESENT", "ABSENT", "LATE"]),
  acknowledgement: z.string().max(120).optional(),
});

const correctAttendanceSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PRESENT", "ABSENT", "LATE"]),
  correctionNote: z
    .string()
    .trim()
    .min(5, "Correction reason must be at least 5 characters.")
    .max(400),
  date: z.string().min(1).optional(),
  vehicleCategory: z.enum(["TWO_WHEELER", "LMV", "HEAVY"]).nullable().optional(),
  instructorId: z.string().min(1).optional(),
  acknowledgement: z.string().max(120).nullable().optional(),
});

function handleAttendanceError(err: unknown) {
  if (err instanceof AttendanceServiceError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  return handleApiError(err);
}

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "";
    const instructorId = url.searchParams.get("instructorId") ?? "";
    const studentId = url.searchParams.get("studentId") ?? "";

    // Aggregated digital attendance card directory for Instructor / Admin portals
    if (view === "cards") {
      if (session.role === "STUDENT") {
        return NextResponse.json(
          { error: "Students can only view their own attendance card." },
          { status: 403 }
        );
      }

      if (session.role === "INSTRUCTOR" && !session.instructorProfile?.id) {
        return NextResponse.json({ students: [] });
      }

      const search = url.searchParams.get("search")?.trim() ?? "";
      const category = url.searchParams.get("category") ?? "";
      const completion = url.searchParams.get("completion") ?? "";

      const where: Prisma.StudentProfileWhereInput = {
        ...(session.role === "INSTRUCTOR"
          ? { assignedInstructorId: session.instructorProfile!.id }
          : instructorId
            ? { assignedInstructorId: instructorId }
            : {}),
        ...(category
          ? {
              course: {
                vehicleCategory: category as never,
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { studentCode: { contains: search, mode: "insensitive" } },
                { user: { fullName: { contains: search, mode: "insensitive" } } },
                { user: { phone: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      };

      const [rawStudents, instructors] = await Promise.all([
        prisma.studentProfile.findMany({
          where,
          select: {
            id: true,
            studentCode: true,
            status: true,
            approvedAt: true,
            address: true,
            twoWheelerTestDate: true,
            fourWheelerTestDate: true,
            additionalClasses: true,
            attendanceCompletedAt: true,
            user: {
              select: {
                fullName: true,
                phone: true,
                avatarUrl: true,
              },
            },
            course: {
              select: {
                id: true,
                code: true,
                name: true,
                vehicleCategory: true,
                hPracticeSessions: true,
                roadPracticeSessions: true,
              },
            },
            assignedInstructor: {
              select: {
                id: true,
                instructorCode: true,
                user: { select: { fullName: true } },
              },
            },
          },
          orderBy: [{ status: "asc" }, { registrationDate: "desc" }],
        }),
        session.role === "ADMIN"
          ? prisma.instructorProfile.findMany({
              where: { isActive: true },
              orderBy: { instructorCode: "asc" },
              select: {
                id: true,
                instructorCode: true,
                user: { select: { fullName: true } },
              },
            })
          : Promise.resolve(undefined),
      ]);

      const countsMap = await getAggregatedAttendanceCounts(
        rawStudents.map((s) => s.id)
      );

      let students: AttendanceCardDirectoryItem[] = rawStudents.map((stu) => {
        const agg = countsMap.get(stu.id);
        const completedCount = agg?.completed ?? 0;
        const profileCard = buildStudentProfileCardData({
          id: stu.id,
          fullName: stu.user.fullName,
          avatarUrl: stu.user.avatarUrl,
          address: stu.address,
          course: stu.course,
          additionalClasses: stu.additionalClasses,
          completedAttendanceCount: completedCount,
          twoWheelerTestDate: stu.twoWheelerTestDate,
          fourWheelerTestDate: stu.fourWheelerTestDate,
        });

        return {
          id: stu.id,
          studentCode: stu.studentCode,
          status: stu.status,
          approvedAt: stu.approvedAt ? stu.approvedAt.toISOString() : null,
          address: stu.address,
          twoWheelerTestDate: stu.twoWheelerTestDate
            ? stu.twoWheelerTestDate.toISOString()
            : null,
          fourWheelerTestDate: stu.fourWheelerTestDate
            ? stu.fourWheelerTestDate.toISOString()
            : null,
          additionalClasses: stu.additionalClasses,
          attendanceCompletedAt: stu.attendanceCompletedAt
            ? stu.attendanceCompletedAt.toISOString()
            : null,
          user: {
            fullName: stu.user.fullName,
            phone: stu.user.phone,
            avatarUrl: stu.user.avatarUrl,
          },
          course: stu.course,
          assignedInstructor: stu.assignedInstructor,
          profileCard,
          categoryBreakdown: {
            twoWheeler: agg?.twoWheeler ?? 0,
            fourWheeler: agg?.fourWheeler ?? 0,
            heavy: agg?.heavy ?? 0,
          },
          lastAttendanceDate: agg?.lastDate ? agg.lastDate.toISOString() : null,
        };
      });

      if (completion === "ZERO") {
        students = students.filter((s) => s.profileCard.completedClasses === 0);
      } else if (completion === "IN_PROGRESS") {
        students = students.filter(
          (s) =>
            s.profileCard.completedClasses > 0 &&
            s.profileCard.remainingClasses > 0
        );
      } else if (completion === "COMPLETED") {
        students = students.filter(
          (s) =>
            s.profileCard.totalAllocatedClasses > 0 &&
            s.profileCard.remainingClasses === 0
        );
      }

      return NextResponse.json({
        students,
        ...(instructors
          ? {
              instructors: instructors.map((i) => ({
                id: i.id,
                instructorCode: i.instructorCode,
                fullName: i.user.fullName,
              })),
            }
          : {}),
      });
    }

    // Standard flat register listing (used by Admin register / compatibility callers)
    let scope: Prisma.AttendanceRecordWhereInput = {};
    if (session.role === "INSTRUCTOR") {
      const instId = session.instructorProfile?.id;
      if (!instId) return NextResponse.json({ records: [] });
      if (studentId) {
        const stu = await prisma.studentProfile.findUnique({
          where: { id: studentId },
          select: { assignedInstructorId: true },
        });
        if (!stu || stu.assignedInstructorId !== instId) {
          return NextResponse.json(
            { error: "You can only view attendance for your assigned students." },
            { status: 403 }
          );
        }
      }
      scope = { student: { assignedInstructorId: instId } };
    } else if (session.role === "STUDENT") {
      if (!session.studentProfile?.id) return NextResponse.json({ records: [] });
      scope = { studentId: session.studentProfile.id };
    }

    const records = await prisma.attendanceRecord.findMany({
      where: {
        ...scope,
        ...(instructorId && session.role === "ADMIN" ? { instructorId } : {}),
        ...(studentId && session.role !== "STUDENT" ? { studentId } : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { fullName: true } },
            course: { select: { name: true, vehicleCategory: true } },
          },
        },
        instructor: {
          select: {
            id: true,
            instructorCode: true,
            user: { select: { fullName: true } },
          },
        },
        booking: {
          select: {
            bookingCode: true,
            sessionType: true,
            startTime: true,
            endTime: true,
            vehicle: { select: { registrationNumber: true } },
          },
        },
        markedBy: { select: { fullName: true, role: true } },
        correctedBy: { select: { fullName: true, role: true } },
        correctionHistory: {
          orderBy: { createdAt: "desc" },
          include: { correctedBy: { select: { fullName: true, role: true } } },
        },
      },
      orderBy: [{ date: "desc" }, { markedAt: "desc" }],
    });

    return NextResponse.json({ records });
  } catch (err) {
    return handleAttendanceError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
    const body = await req.json();
    const parsed = markAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid attendance payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const record = await markStudentAttendanceTx({
      actorUserId: session.userId,
      actorRole: session.role,
      actorInstructorId: session.instructorProfile?.id ?? null,
      studentId: parsed.data.studentId,
      instructorId: parsed.data.instructorId,
      bookingId: parsed.data.bookingId,
      classNumber: parsed.data.classNumber,
      vehicleCategory: parsed.data.vehicleCategory,
      date: parsed.data.date,
      status: parsed.data.status,
      acknowledgement: parsed.data.acknowledgement,
    });

    const card = await getStudentAttendanceCardPayload(parsed.data.studentId, {
      role: session.role,
      userId: session.userId,
      instructorId: session.instructorProfile?.id ?? null,
    });

    return NextResponse.json({ record, card }, { status: 201 });
  } catch (err) {
    return handleAttendanceError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = correctAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid attendance correction payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const record = await correctStudentAttendanceTx({
      actorUserId: session.userId,
      actorRole: session.role,
      id: parsed.data.id,
      status: parsed.data.status,
      correctionNote: parsed.data.correctionNote,
      date: parsed.data.date,
      vehicleCategory: parsed.data.vehicleCategory,
      instructorId: parsed.data.instructorId,
      acknowledgement: parsed.data.acknowledgement,
    });

    const card = await getStudentAttendanceCardPayload(record.studentId, {
      role: session.role,
      userId: session.userId,
    });

    return NextResponse.json({ record, card });
  } catch (err) {
    return handleAttendanceError(err);
  }
}
