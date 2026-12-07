import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  AttendanceServiceError,
  getStudentAttendanceCardPayload,
  updateStudentAdditionalClassesTx,
} from "@/lib/attendance-service";

const allocationSchema = z.object({
  studentId: z.string().min(1),
  additionalClasses: z.number().int().min(0).max(60),
  reason: z.string().trim().min(3, "Reason must be at least 3 characters.").max(300),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = allocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid allocation payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await updateStudentAdditionalClassesTx({
      actorUserId: session.userId,
      actorRole: session.role,
      studentId: parsed.data.studentId,
      additionalClasses: parsed.data.additionalClasses,
      reason: parsed.data.reason,
    });

    const card = await getStudentAttendanceCardPayload(parsed.data.studentId, {
      role: session.role,
      userId: session.userId,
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
