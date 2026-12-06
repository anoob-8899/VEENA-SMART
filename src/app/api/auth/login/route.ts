import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_STUDENT_LOGIN_STATUSES,
  ROLE_HOME,
  createUserSessionAndCookie,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { checkRateLimit, clearRateLimit } from "@/lib/rate-limit";

const loginSchema = z
  .object({
    userId: z.string().trim().min(1).max(160).optional(),
    identifier: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().min(1).max(160).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((d) => Boolean(d.userId || d.identifier || d.email), {
    message: "User ID is required.",
  });

function getClientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter both your User ID and password." },
        { status: 400 }
      );
    }

    const rawIdentifier = (
      parsed.data.userId ??
      parsed.data.identifier ??
      parsed.data.email ??
      ""
    ).trim();
    const lowerIdentifier = rawIdentifier.toLowerCase();
    const rateKey = `login:${getClientIp(req)}:${lowerIdentifier}`;

    const rate = checkRateLimit(rateKey, 15, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many sign-in attempts. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        },
        { status: 429 }
      );
    }

    const isEmailLookup = rawIdentifier.includes("@");
    const user = await prisma.user.findFirst({
      where: isEmailLookup
        ? { email: lowerIdentifier }
        : {
            OR: [
              { userCode: { equals: rawIdentifier, mode: "insensitive" } },
              { studentProfile: { is: { studentCode: { equals: rawIdentifier, mode: "insensitive" } } } },
              { instructorProfile: { is: { instructorCode: { equals: rawIdentifier, mode: "insensitive" } } } },
            ],
          },
      include: {
        studentProfile: {
          select: { id: true, studentCode: true, status: true },
        },
        instructorProfile: {
          select: { id: true, instructorCode: true, isActive: true },
        },
      },
    });

    if (!user) {
      await verifyDummyPassword(parsed.data.password);
      return NextResponse.json({ error: "Invalid User ID or password." }, { status: 401 });
    }

    const validPassword = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!validPassword) {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: "USER_LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        details: { submittedId: rawIdentifier },
      });
      return NextResponse.json({ error: "Invalid User ID or password." }, { status: 401 });
    }

    // Account status verification AFTER credential check to prevent enumeration
    if (!user.isActive) {
      return NextResponse.json(
        { error: "Your account is inactive. Please contact the Veena Driving School office." },
        { status: 403 }
      );
    }

    if (user.role === "INSTRUCTOR") {
      if (!user.instructorProfile || !user.instructorProfile.isActive) {
        return NextResponse.json(
          { error: "Your instructor account is inactive. Please contact the Veena Driving School office." },
          { status: 403 }
        );
      }
    }

    if (user.role === "STUDENT") {
      if (!user.studentProfile) {
        return NextResponse.json(
          { error: "Student account profile is unavailable. Please contact the school office." },
          { status: 403 }
        );
      }
      if (user.studentProfile.status === "PENDING") {
        return NextResponse.json(
          { error: "Your student account is pending office approval. Please contact Veena Driving School." },
          { status: 403 }
        );
      }
      if (user.studentProfile.status === "REJECTED") {
        return NextResponse.json(
          { error: "Your student registration was not approved. Please contact the Veena Driving School office." },
          { status: 403 }
        );
      }
      if (user.studentProfile.status === "INACTIVE") {
        return NextResponse.json(
          { error: "Your student account is inactive. Please contact the Veena Driving School office." },
          { status: 403 }
        );
      }
      if (!ALLOWED_STUDENT_LOGIN_STATUSES.has(user.studentProfile.status)) {
        return NextResponse.json(
          { error: "Your account is not eligible for portal sign-in. Contact the school office." },
          { status: 403 }
        );
      }
    }

    clearRateLimit(rateKey);

    const resolvedUserCode =
      user.userCode ??
      user.studentProfile?.studentCode ??
      user.instructorProfile?.instructorCode ??
      null;

    await createUserSessionAndCookie({
      userId: user.id,
      tokenVersion: user.tokenVersion,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      userCode: resolvedUserCode,
      studentStatus: user.studentProfile?.status,
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      details: { userCode: resolvedUserCode, email: user.email },
    });

    return NextResponse.json({
      user: {
        id: user.id,
        userCode: resolvedUserCode,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
        studentStatus: user.studentProfile?.status ?? null,
      },
      redirectTo: ROLE_HOME[user.role],
    });
  } catch (err) {
    console.error("[Login Error]", err);
    return NextResponse.json(
      { error: "Authentication service unavailable. Verify database connection." },
      { status: 500 }
    );
  }
}
