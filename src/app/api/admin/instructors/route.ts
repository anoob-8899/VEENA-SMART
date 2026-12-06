import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createInstructorSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8).default("Instructor@Veena2026"),
  experienceYears: z.number().int().min(0).max(60),
  licenceNumber: z.string().optional(),
  vehicleCategories: z.array(z.string()).default(["LMV"]),
  specialisations: z.array(z.string()).default([]),
  bio: z.string().min(10),
  avatarUrl: z.string().optional(),
});

export async function GET() {
  try {
    await requireRole(["ADMIN", "STUDENT", "INSTRUCTOR"]);
    const instructors = await prisma.instructorProfile.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true, isActive: true } },
        vehicles: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
        _count: { select: { students: true, bookings: true, reviews: true } },
      },
      orderBy: { instructorCode: "asc" },
    });
    return NextResponse.json({ instructors });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = createInstructorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid instructor payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email already in use." }, { status: 409 });
    }

    const count = await prisma.instructorProfile.count();
    const instructorCode = `VDS-INS-${String(count + 1).padStart(2, "0")}`;
    const passwordHash = await hashPassword(parsed.data.password);

    const created = await prisma.user.create({
      data: {
        email,
        phone: parsed.data.phone.trim(),
        passwordHash,
        fullName: parsed.data.fullName.trim(),
        role: "INSTRUCTOR",
        avatarUrl: parsed.data.avatarUrl ?? null,
        instructorProfile: {
          create: {
            instructorCode,
            experienceYears: parsed.data.experienceYears,
            licenceNumber: parsed.data.licenceNumber ?? null,
            vehicleCategories: parsed.data.vehicleCategories,
            specialisations: parsed.data.specialisations,
            bio: parsed.data.bio,
          },
        },
      },
      include: { instructorProfile: true },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_INSTRUCTOR",
      entityType: "InstructorProfile",
      entityId: created.instructorProfile?.id,
      details: { instructorCode, fullName: created.fullName },
    });

    return NextResponse.json({ instructor: created.instructorProfile }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
