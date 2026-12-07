import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { buildCsvDocument } from "@/lib/csv";
import { formatIstTimestampTime, getIstDateKey } from "@/lib/timezone";

export async function GET(req: Request) {
  try {
    await requireRole(["ADMIN"]);
    const url = new URL(req.url);
    const type = url.searchParams.get("type") ?? "students";

    let csv = "";
    if (type === "students") {
      const rows = await prisma.studentProfile.findMany({
        include: { user: true, course: true, assignedInstructor: { include: { user: true } } },
      });
      csv = buildCsvDocument(
        ["Student Code", "Full Name", "Email", "Phone", "Status", "Course", "Instructor", "Registered"],
        rows.map((s) => [
          s.studentCode,
          s.user.fullName,
          s.user.email,
          s.user.phone,
          s.status,
          s.course?.name ?? "",
          s.assignedInstructor?.user.fullName ?? "",
          s.registrationDate.toISOString(),
        ])
      );
    } else if (type === "attendance") {
      const rows = await prisma.attendanceRecord.findMany({
        include: {
          student: { include: { user: true } },
          instructor: { include: { user: true } },
          booking: true,
        },
        orderBy: [{ date: "desc" }, { markedAt: "desc" }],
      });
      csv = buildCsvDocument(
        [
          "IST Date",
          "Class #",
          "Student Code",
          "Student",
          "Instructor",
          "Vehicle Category",
          "Session",
          "Status",
          "Marked Time (IST)",
          "Acknowledgement",
          "Correction Note",
        ],
        rows.map((a) => [
          getIstDateKey(a.date),
          a.classNumber ?? "",
          a.student.studentCode,
          a.student.user.fullName,
          a.instructor.user.fullName,
          a.vehicleCategory ?? "",
          a.booking ? `${a.booking.bookingCode} (${a.booking.sessionType})` : "General",
          a.status,
          formatIstTimestampTime(a.markedAt) ?? "",
          a.acknowledgement ?? "",
          a.correctionNote ?? "",
        ])
      );
    } else if (type === "sessions") {
      const rows = await prisma.booking.findMany({
        include: {
          student: { include: { user: true } },
          instructor: { include: { user: true } },
          vehicle: true,
        },
        orderBy: { scheduledDate: "desc" },
      });
      csv = buildCsvDocument(
        ["Booking Code", "Date", "Time", "Type", "Status", "Queue Pos", "Student", "Instructor", "Vehicle"],
        rows.map((b) => [
          b.bookingCode,
          b.scheduledDate.toISOString().slice(0, 10),
          `${b.startTime}-${b.endTime}`,
          b.sessionType,
          b.status,
          b.queuePosition ?? "",
          b.student?.user.fullName ?? b.guestName ?? "Guest Visitor",
          b.instructor.user.fullName,
          b.vehicle?.registrationNumber ?? "",
        ])
      );
    } else {
      const rows = await prisma.vehicle.findMany({
        include: { assignedInstructor: { include: { user: true } }, _count: { select: { bookings: true } } },
      });
      csv = buildCsvDocument(
        ["Reg Number", "Model", "Category", "Status", "Assigned Instructor", "Total Sessions", "Tracker ID"],
        rows.map((v) => [
          v.registrationNumber,
          v.makeModel,
          v.vehicleCategory,
          v.status,
          v.assignedInstructor?.user.fullName ?? "",
          v._count.bookings,
          v.gpsTrackerId ?? "",
        ])
      );
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veena-${type}-report-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
