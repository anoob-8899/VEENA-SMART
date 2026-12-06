import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const updateInstructorSchema = z.object({
  fullName: z.string().min(2).optional(),
  phone: z.string().min(8).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  licenceNumber: z.string().optional(),
  vehicleCategories: z.array(z.string()).optional(),
  specialisations: z.array(z.string()).optional(),
  bio: z.string().optional(),
  isAvailable: z.boolean().optional(),
  canEditProfile: z.boolean().optional(),
  isActive: z.boolean().optional(),
  avatarUrl: z
    .string()
    .max(600_000)
    .nullable()
    .optional()
    .refine(
      (val) => !val || val.startsWith("https://") || val.startsWith("http://") || val.startsWith("data:image/"),
      "Avatar must be an image URL or image data URI"
    ),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateInstructorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const existing = await prisma.instructorProfile.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Instructor not found" }, { status: 404 });
    }

    if (session.role === "INSTRUCTOR") {
      if (existing.userId !== session.userId) {
        return NextResponse.json({ error: "Cannot edit another instructor's profile" }, { status: 403 });
      }
      if (!existing.canEditProfile) {
        return NextResponse.json({ error: "Profile editing is disabled by Admin" }, { status: 403 });
      }
    }

    const updated = await prisma.instructorProfile.update({
      where: { id },
      data: {
        ...(parsed.data.experienceYears !== undefined ? { experienceYears: parsed.data.experienceYears } : {}),
        ...(parsed.data.bio !== undefined ? { bio: parsed.data.bio } : {}),
        ...(parsed.data.isAvailable !== undefined ? { isAvailable: parsed.data.isAvailable } : {}),
        ...(session.role === "ADMIN"
          ? {
              ...(parsed.data.licenceNumber !== undefined ? { licenceNumber: parsed.data.licenceNumber } : {}),
              ...(parsed.data.vehicleCategories !== undefined
                ? { vehicleCategories: parsed.data.vehicleCategories }
                : {}),
              ...(parsed.data.specialisations !== undefined
                ? { specialisations: parsed.data.specialisations }
                : {}),
              ...(parsed.data.canEditProfile !== undefined ? { canEditProfile: parsed.data.canEditProfile } : {}),
              ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
            }
          : {}),
        user: {
          update: {
            ...(parsed.data.fullName ? { fullName: parsed.data.fullName } : {}),
            ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
            ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
            ...(session.role === "ADMIN" && parsed.data.isActive !== undefined
              ? { isActive: parsed.data.isActive }
              : {}),
          },
        },
      },
      include: { user: { select: { fullName: true, email: true, phone: true, avatarUrl: true } } },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "UPDATED_INSTRUCTOR_PROFILE",
      entityType: "InstructorProfile",
      entityId: id,
      details: parsed.data,
    });

    return NextResponse.json({ instructor: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
