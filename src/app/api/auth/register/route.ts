import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8).max(100),
  address: z.string().max(250).optional(),
  courseId: z.string().optional(),
  emergencyContact: z.string().max(40).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please complete all required fields.", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    if (parsed.data.courseId) {
      const course = await prisma.course.findFirst({
        where: { id: parsed.data.courseId, isActive: true },
        select: { id: true },
      });
      if (!course) {
        return NextResponse.json({ error: "Selected course is invalid or inactive." }, { status: 400 });
      }
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const studentCode = generateShortCode("VDS-STU");

    const user = await prisma.user.create({
      data: {
        email,
        phone: parsed.data.phone.trim(),
        passwordHash,
        fullName: parsed.data.fullName.trim(),
        role: "STUDENT",
        studentProfile: {
          create: {
            studentCode,
            status: "PENDING",
            address: parsed.data.address?.trim() ?? null,
            courseId: parsed.data.courseId || null,
            emergencyContact: parsed.data.emergencyContact?.trim() ?? null,
          },
        },
      },
      include: { studentProfile: true },
    });

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: "STUDENT",
      studentStatus: "PENDING",
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: "STUDENT",
      action: "STUDENT_REGISTERED",
      entityType: "StudentProfile",
      entityId: user.studentProfile?.id,
      details: { studentCode, status: "PENDING" },
    });

    const admins = await prisma.user.findMany({ where: { role: "ADMIN", isActive: true } });
    for (const admin of admins) {
      await dispatchNotification({
        userId: admin.id,
        title: "New Student Registration",
        message: `${user.fullName} (${studentCode}) registered and is awaiting approval.`,
        type: "APPROVAL",
        linkUrl: "/admin/students",
      });
    }

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: "STUDENT",
          studentStatus: "PENDING",
          studentCode,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Register Error]", err);
    return NextResponse.json({ error: "Registration failed. Verify database connection." }, { status: 500 });
  }
}
