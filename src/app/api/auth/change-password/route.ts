import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createUserSessionAndCookie,
  hashPassword,
  invalidateAllUserSessions,
  requireRole,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const body = await req.json().catch(() => null);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide your current password and a valid new password (min 8 chars)." },
        { status: 400 }
      );
    }

    const strengthError = validatePasswordStrength(parsed.data.newPassword);
    if (strengthError) {
      return NextResponse.json({ error: strengthError }, { status: 400 });
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: "New password must be different from your current password." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        passwordHash: true,
        email: true,
        fullName: true,
        role: true,
        userCode: true,
        studentProfile: { select: { status: true } },
      },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const valid = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { passwordHash, mustChangePassword: false },
    });

    const newVersion = await invalidateAllUserSessions(dbUser.id);
    await createUserSessionAndCookie({
      userId: dbUser.id,
      tokenVersion: newVersion,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role,
      userCode: dbUser.userCode,
      studentStatus: dbUser.studentProfile?.status,
    });

    await recordAuditLog({
      actorId: dbUser.id,
      actorRole: dbUser.role,
      action: "USER_CHANGED_PASSWORD",
      entityType: "User",
      entityId: dbUser.id,
    });

    return NextResponse.json({ ok: true, message: "Password updated successfully." });
  } catch (err) {
    return handleApiError(err);
  }
}
