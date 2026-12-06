import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const updateOwnProfileSchema = z.object({
  bio: z.string().min(10).max(1000).optional(),
  isAvailable: z.boolean().optional(),
  phone: z.string().min(8).max(20).optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    const body = await req.json().catch(() => null);
    const parsed = updateOwnProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid instructor profile update payload." },
        { status: 400 }
      );
    }

    const existing = await prisma.instructorProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true, canEditProfile: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Instructor profile not found." }, { status: 404 });
    }
    if (!existing.canEditProfile) {
      return NextResponse.json(
        { error: "Profile editing is disabled by Admin." },
        { status: 403 }
      );
    }

    const updated = await prisma.instructorProfile.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.bio !== undefined ? { bio: parsed.data.bio.trim() } : {}),
        ...(parsed.data.isAvailable !== undefined ? { isAvailable: parsed.data.isAvailable } : {}),
        ...(parsed.data.phone
          ? { user: { update: { phone: parsed.data.phone.trim() } } }
          : {}),
      },
      include: {
        user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } },
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "INSTRUCTOR_UPDATED_OWN_PROFILE",
      entityType: "InstructorProfile",
      entityId: existing.id,
      details: parsed.data,
    });

    return NextResponse.json({ instructor: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
