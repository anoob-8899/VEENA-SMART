import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  AttendanceServiceError,
  getStudentAttendanceCardPayload,
} from "@/lib/attendance-service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ studentId: string }> }
) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const { studentId } = await context.params;

    const card = await getStudentAttendanceCardPayload(studentId, {
      role: session.role,
      userId: session.userId,
      instructorId: session.instructorProfile?.id ?? null,
      studentId: session.studentProfile?.id ?? null,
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
