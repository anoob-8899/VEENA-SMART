import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    const { id } = await context.params;

    const inst = await prisma.instructorProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!inst) {
      return NextResponse.json({ error: "Instructor profile not found." }, { status: 403 });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      select: {
        id: true,
        studentCode: true,
        status: true,
        address: true,
        dateOfBirth: true,
        emergencyContact: true,
        learnerLicenceNumber: true,
        learnerLicenceExpiry: true,
        drivingLicenceNumber: true,
        drivingLicenceExpiry: true,
        twoWheelerTestDate: true,
        fourWheelerTestDate: true,
        drivingTestLocation: true,
        registrationDate: true,
        approvedAt: true,
        assignedInstructorId: true,
        additionalClasses: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            isActive: true,
          },
        },
        course: {
          select: {
            id: true,
            name: true,
            code: true,
            vehicleCategory: true,
            hPracticeSessions: true,
            roadPracticeSessions: true,
          },
        },
        assignedInstructor: {
          select: {
            id: true,
            user: { select: { id: true, fullName: true } },
            vehicles: {
              select: { id: true, registrationNumber: true, makeModel: true, status: true },
            },
          },
        },
        bookings: {
          where: { instructorId: inst.id },
          orderBy: [{ scheduledDate: "desc" }, { startTime: "desc" }],
          select: {
            id: true,
            bookingCode: true,
            sessionType: true,
            scheduledDate: true,
            startTime: true,
            endTime: true,
            status: true,
            dailyStatus: true,
            dailyStatusNote: true,
            cancelledReason: true,
            queuePosition: true,
            vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
          },
        },
        attendanceRecords: {
          where: { instructorId: inst.id },
          orderBy: { date: "desc" },
          select: {
            id: true,
            date: true,
            status: true,
            acknowledgement: true,
            correctionNote: true,
          },
        },
        progressRecords: {
          include: { category: { select: { id: true, name: true } } },
        },
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    if (student.assignedInstructorId !== inst.id) {
      return NextResponse.json(
        { error: "You can only view records for students assigned to you." },
        { status: 403 }
      );
    }

    const attendanceCounts = await getAggregatedAttendanceCounts([student.id]);

    const profileCard = buildStudentProfileCardData({
      id: student.id,
      fullName: student.user.fullName,
      avatarUrl: student.user.avatarUrl,
      address: student.address,
      course: student.course,
      additionalClasses: student.additionalClasses,
      completedAttendanceCount: attendanceCounts.get(student.id)?.completed ?? 0,
      twoWheelerTestDate: student.twoWheelerTestDate,
      fourWheelerTestDate: student.fourWheelerTestDate,
    });

    // Security: Instructors never receive payment records, internal admin notes, or rejection metadata
    return NextResponse.json({ student: { ...student, profileCard } });
  } catch (err) {
    return handleApiError(err);
  }
}
