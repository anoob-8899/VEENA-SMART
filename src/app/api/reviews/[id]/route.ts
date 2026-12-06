import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const moderateSchema = z.object({
  isModerated: z.boolean().optional(),
  adminResponse: z.string().nullable().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid moderation payload" }, { status: 400 });
    }

    const updated = await prisma.instructorReview.update({
      where: { id },
      data: parsed.data,
    });

    const stats = await prisma.instructorReview.aggregate({
      where: { instructorId: updated.instructorId, isModerated: false },
      _avg: { rating: true },
      _count: { id: true },
    });

    await prisma.instructorProfile.update({
      where: { id: updated.instructorId },
      data: {
        ratingAverage: Number((stats._avg.rating ?? 0).toFixed(2)),
        reviewCount: stats._count.id,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_MODERATED_REVIEW",
      entityType: "InstructorReview",
      entityId: id,
      details: parsed.data,
    });

    return NextResponse.json({ review: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
