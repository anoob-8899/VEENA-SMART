import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  AttendanceServiceError,
  getStudentAttendanceCardPayload,
} from "@/lib/attendance-service";

export async function GET() {
  try {
    const session = await requireRole(["STUDENT"]);
    const studentId = session.studentProfile?.id;
    if (!studentId) {
      return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
    }

    const card = await getStudentAttendanceCardPayload(studentId, {
      role: session.role,
      userId: session.userId,
      studentId,
    });

    return NextResponse.json({ card });
  } catch (err) {
    if (err instanceof AttendanceServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return handleApiError(err);
  }
}
