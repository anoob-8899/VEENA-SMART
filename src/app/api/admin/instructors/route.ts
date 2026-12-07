import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  generateTemporaryPassword,
  hashPassword,
  requireRole,
  validatePasswordStrength,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createInstructorSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  instructorCode: z
    .string()
    .trim()
    .min(4)
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/, "Instructor ID may only contain letters, numbers, and hyphens")
    .optional()
    .or(z.literal("")),
  password: z.string().max(100).optional(),
  generateTempPassword: z.boolean().optional(),
  experienceYears: z.number().int().min(0).max(60),
  licenceNumber: z.string().optional(),
  vehicleCategories: z.array(z.string()).default(["LMV"]),
  specialisations: z.array(z.string()).default([]),
  bio: z.string().min(10),
  avatarUrl: z.string().optional(),
});

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const instructors = await prisma.instructorProfile.findMany({
      include: {
        user: { select: { id: true, userCode: true, fullName: true, email: true, phone: true, avatarUrl: true, isActive: true } },
        vehicles: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
        _count: { select: { students: true, vehicles: true, bookings: true, reviews: true } },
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

    let temporaryPassword = parsed.data.password?.trim() ?? "";
    if (parsed.data.generateTempPassword) {
      temporaryPassword = generateTemporaryPassword(12);
    } else if (!temporaryPassword) {
      return NextResponse.json(
        { error: "A temporary password is required (or select auto-generate)." },
        { status: 400 }
      );
    } else {
      const strengthError = validatePasswordStrength(temporaryPassword);
      if (strengthError) {
        return NextResponse.json({ error: strengthError }, { status: 400 });
      }
    }

    const count = await prisma.instructorProfile.count();
    const requestedCode = parsed.data.instructorCode?.trim().toUpperCase();
    const instructorCode = requestedCode || `VDS-INS-${String(count + 1).padStart(2, "0")}`;
    const [existingCode, existingUserCode] = await Promise.all([
      prisma.instructorProfile.findUnique({ where: { instructorCode }, select: { id: true } }),
      prisma.user.findUnique({ where: { userCode: instructorCode }, select: { id: true } }),
    ]);
    if (existingCode || existingUserCode) {
      return NextResponse.json({ error: `Instructor ID "${instructorCode}" is already assigned.` }, { status: 409 });
    }

    const passwordHash = await hashPassword(temporaryPassword);

    const created = await prisma.user.create({
      data: {
        email,
        userCode: instructorCode,
        phone: parsed.data.phone.trim(),
        passwordHash,
        fullName: parsed.data.fullName.trim(),
        role: "INSTRUCTOR",
        mustChangePassword: true,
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

    return NextResponse.json(
      {
        instructor: created.instructorProfile,
        credentials: {
          userCode: instructorCode,
          email: created.email,
          temporaryPassword,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
