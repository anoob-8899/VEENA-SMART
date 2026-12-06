import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const patchUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(100).optional(),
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
      return NextResponse.json({ error: "You cannot deactivate your own admin account." }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const passwordHash = parsed.data.newPassword
      ? await hashPassword(parsed.data.newPassword)
      : undefined;

    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(parsed.data.fullName ? { fullName: parsed.data.fullName.trim() } : {}),
        ...(parsed.data.phone ? { phone: parsed.data.phone.trim() } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_UPDATED_USER",
      entityType: "User",
      entityId: id,
      details: {
        fullName: parsed.data.fullName,
        isActive: parsed.data.isActive,
        passwordReset: Boolean(parsed.data.newPassword),
      },
    });

    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
