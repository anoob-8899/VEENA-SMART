import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import { buildStudentProfileCardData } from "@/lib/portal/student-profile-card";

export async function GET(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    const inst = await prisma.instructorProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!inst) {
      return NextResponse.json({ students: [] });
    }

    const url = new URL(req.url);
    const search = url.searchParams.get("search")?.trim() ?? "";

    const students = await prisma.studentProfile.findMany({
      where: {
        assignedInstructorId: inst.id,
        ...(search
          ? {
              OR: [
                { studentCode: { contains: search, mode: "insensitive" } },
                { user: { fullName: { contains: search, mode: "insensitive" } } },
                { user: { phone: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        studentCode: true,
        status: true,
        approvedAt: true,
        address: true,
        registrationDate: true,
        learnerLicenceNumber: true,
        drivingLicenceNumber: true,
        twoWheelerTestDate: true,
        fourWheelerTestDate: true,
        drivingTestLocation: true,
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
        bookings: {
          select: {
            sessionType: true,
            scheduledDate: true,
            status: true,
            dailyStatus: true,
          },
        },
      },
      orderBy: { registrationDate: "desc" },
    });

    const attendanceCounts = await getAggregatedAttendanceCounts(students.map((s) => s.id));

    const enrichedStudents = students.map(({ bookings, ...stu }) => {
      void bookings;
      return {
        ...stu,
        profileCard: buildStudentProfileCardData({
          id: stu.id,
          fullName: stu.user.fullName,
          avatarUrl: stu.user.avatarUrl,
          address: stu.address,
          course: stu.course,
          additionalClasses: stu.additionalClasses,
          completedAttendanceCount: attendanceCounts.get(stu.id)?.completed ?? 0,
          twoWheelerTestDate: stu.twoWheelerTestDate,
          fourWheelerTestDate: stu.fourWheelerTestDate,
        }),
      };
    });

    return NextResponse.json({ students: enrichedStudents });
  } catch (err) {
    return handleApiError(err);
  }
}
