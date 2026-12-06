import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  generateTemporaryPassword,
  hashPassword,
  invalidateAllUserSessions,
  requireRole,
  validatePasswordStrength,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";

const resetSchema = z.object({
  newPassword: z.string().max(100).optional(),
  generateTempPassword: z.boolean().default(false),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid password reset request." }, { status: 400 });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    let temporaryPassword = parsed.data.newPassword?.trim() ?? "";
    if (parsed.data.generateTempPassword || !temporaryPassword) {
      temporaryPassword = generateTemporaryPassword(12);
    } else {
      const strengthError = validatePasswordStrength(temporaryPassword);
      if (strengthError) {
        return NextResponse.json({ error: strengthError }, { status: 400 });
      }
    }

    const passwordHash = await hashPassword(temporaryPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: student.userId },
        data: { passwordHash, mustChangePassword: true },
      });
      await tx.passwordResetRequest.updateMany({
        where: { userId: student.userId, status: "PENDING" },
        data: { status: "RESOLVED", resolvedById: session.userId, resolvedAt: new Date() },
      });
    });

    await invalidateAllUserSessions(student.userId);

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_RESET_STUDENT_PASSWORD",
      entityType: "StudentProfile",
      entityId: student.id,
      details: { studentCode: student.studentCode },
    });

    await dispatchNotification({
      userId: student.userId,
      title: "Password Reset by School Office",
      message:
        "Your portal password was reset by the Veena Driving School office. Please sign in with your new temporary password and update it immediately.",
      type: "SYSTEM",
      linkUrl: "/student/profile",
    });

    return NextResponse.json({
      ok: true,
      studentCode: student.studentCode,
      temporaryPassword,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
