import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  generateTemporaryPassword,
  hashPassword,
  requireRole,
  validatePasswordStrength,
} from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createAdminUserSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  userCode: z
    .string()
    .trim()
    .min(4)
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/, "User ID may only contain letters, numbers, and hyphens")
    .optional()
    .or(z.literal("")),
  password: z.string().max(100).optional(),
  generateTempPassword: z.boolean().optional(),
  role: z.literal("ADMIN").default("ADMIN"),
});

export async function GET(req: Request) {
  try {
    await requireRole(["ADMIN"]);
    const url = new URL(req.url);
    const role = url.searchParams.get("role") ?? "";
    const search = url.searchParams.get("search")?.trim() ?? "";

    const [users, resetRequests] = await Promise.all([
      prisma.user.findMany({
        where: {
          ...(role ? { role: role as never } : {}),
          ...(search
            ? {
                OR: [
                  { fullName: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { userCode: { contains: search, mode: "insensitive" } },
                  { phone: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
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
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          studentProfile: { select: { id: true, studentCode: true, status: true } },
          instructorProfile: { select: { id: true, instructorCode: true, isAvailable: true, isActive: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.passwordResetRequest.findMany({
        where: { status: "PENDING" },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              userCode: true,
              phone: true,
              role: true,
              studentProfile: { select: { id: true, studentCode: true } },
              instructorProfile: { select: { id: true, instructorCode: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return NextResponse.json({ users, resetRequests });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = createAdminUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid admin user payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
    }

    let temporaryPassword = parsed.data.password?.trim() ?? "";
    if (parsed.data.generateTempPassword) {
      temporaryPassword = generateTemporaryPassword(12);
    } else if (!temporaryPassword) {
      return NextResponse.json(
        { error: "A password is required (or choose auto-generate)." },
        { status: 400 }
      );
    } else {
      const strengthError = validatePasswordStrength(temporaryPassword);
      if (strengthError) {
        return NextResponse.json({ error: strengthError }, { status: 400 });
      }
    }

    const userCode = parsed.data.userCode?.trim().toUpperCase() || generateShortCode("VDS-ADM");
    const existingCode = await prisma.user.findUnique({ where: { userCode }, select: { id: true } });
    if (existingCode) {
      return NextResponse.json({ error: `User ID "${userCode}" is already assigned.` }, { status: 409 });
    }

    const passwordHash = await hashPassword(temporaryPassword);
    const user = await prisma.user.create({
      data: {
        email,
        userCode,
        phone: parsed.data.phone.trim(),
        fullName: parsed.data.fullName.trim(),
        passwordHash,
        role: "ADMIN",
        isActive: true,
        mustChangePassword: true,
      },
      select: {
        id: true,
        email: true,
        userCode: true,
        phone: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_ADMIN_USER",
      entityType: "User",
      entityId: user.id,
      details: { email: user.email, userCode: user.userCode, fullName: user.fullName },
    });

    return NextResponse.json(
      {
        user,
        credentials: { userCode, email: user.email, temporaryPassword },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
