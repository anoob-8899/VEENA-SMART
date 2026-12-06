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

const patchUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().max(100).optional(),
  generateTempPassword: z.boolean().optional(),
  dismissResetRequests: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid user update payload" }, { status: 400 });
    }

    if (id === session.userId && parsed.data.isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own admin account." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      include: {
        instructorProfile: { select: { id: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    let temporaryPassword: string | undefined;
    if (parsed.data.generateTempPassword) {
      temporaryPassword = generateTemporaryPassword(12);
    } else if (parsed.data.newPassword !== undefined && parsed.data.newPassword.trim()) {
      const trimmedPw = parsed.data.newPassword.trim();
      const strengthError = validatePasswordStrength(trimmedPw);
      if (strengthError) {
        return NextResponse.json({ error: strengthError }, { status: 400 });
      }
      temporaryPassword = trimmedPw;
    }

    const passwordHash = temporaryPassword ? await hashPassword(temporaryPassword) : undefined;

    const user = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          ...(parsed.data.fullName ? { fullName: parsed.data.fullName.trim() } : {}),
          ...(parsed.data.phone ? { phone: parsed.data.phone.trim() } : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          ...(passwordHash ? { passwordHash, mustChangePassword: true } : {}),
        },
        select: {
          id: true,
          email: true,
          userCode: true,
          phone: true,
          fullName: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          updatedAt: true,
        },
      });

      if (parsed.data.isActive !== undefined && existing.instructorProfile) {
        await tx.instructorProfile.update({
          where: { id: existing.instructorProfile.id },
          data: { isActive: parsed.data.isActive },
        });
      }

      if (passwordHash || parsed.data.dismissResetRequests) {
        await tx.passwordResetRequest.updateMany({
          where: { userId: id, status: "PENDING" },
          data: {
            status: passwordHash ? "RESOLVED" : "DISMISSED",
            resolvedById: session.userId,
            resolvedAt: new Date(),
          },
        });
      }

      return updatedUser;
    });

    if (parsed.data.isActive === false || passwordHash) {
      await invalidateAllUserSessions(id);
    }

    if (passwordHash) {
      await dispatchNotification({
        userId: id,
        title: "Password Reset by Administrator",
        message:
          "Your Veena Driving School portal password has been reset by the office. Please sign in with your new temporary password.",
        type: "SYSTEM",
      });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_UPDATED_USER",
      entityType: "User",
      entityId: id,
      details: {
        fullName: parsed.data.fullName,
        isActive: parsed.data.isActive,
        passwordReset: Boolean(passwordHash),
      },
    });

    return NextResponse.json({
      user,
      ...(temporaryPassword ? { temporaryPassword } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
