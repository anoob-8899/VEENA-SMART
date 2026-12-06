import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { checkRateLimit } from "@/lib/rate-limit";

const forgotSchema = z.object({
  userId: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(25),
});

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function phonesMatch(stored: string, submitted: string): boolean {
  const a = normalizeDigits(stored);
  const b = normalizeDigits(submitted);
  if (!a || !b) return false;
  if (a === b) return true;
  return a.length >= 10 && b.length >= 10 && a.slice(-10) === b.slice(-10);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter both your User ID and registered phone number." },
        { status: 400 }
      );
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`forgot:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many recovery requests. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
        },
        { status: 429 }
      );
    }

    const rawId = parsed.data.userId.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: rawId.toLowerCase() },
          { userCode: { equals: rawId, mode: "insensitive" } },
          { studentProfile: { is: { studentCode: { equals: rawId, mode: "insensitive" } } } },
          { instructorProfile: { is: { instructorCode: { equals: rawId, mode: "insensitive" } } } },
        ],
      },
      include: {
        studentProfile: { select: { studentCode: true, status: true } },
        instructorProfile: { select: { instructorCode: true, isActive: true } },
      },
    });

    if (
      user &&
      user.isActive &&
      phonesMatch(user.phone, parsed.data.phone) &&
      !(user.role === "STUDENT" && user.studentProfile?.status === "REJECTED")
    ) {
      const existingPending = await prisma.passwordResetRequest.findFirst({
        where: { userId: user.id, status: "PENDING" },
        select: { id: true },
      });

      if (!existingPending) {
        const reqRecord = await prisma.passwordResetRequest.create({
          data: {
            userId: user.id,
            submittedId: rawId,
            phone: parsed.data.phone.trim(),
            status: "PENDING",
          },
        });

        await recordAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: "PASSWORD_RESET_REQUESTED",
          entityType: "PasswordResetRequest",
          entityId: reqRecord.id,
          details: { submittedId: rawId },
        });

        const admins = await prisma.user.findMany({
          where: { role: "ADMIN", isActive: true },
          select: { id: true },
        });
        const displayCode =
          user.userCode ??
          user.studentProfile?.studentCode ??
          user.instructorProfile?.instructorCode ??
          user.email;

        for (const admin of admins) {
          await dispatchNotification({
            userId: admin.id,
            title: "Password Reset Requested",
            message: `${user.fullName} (${displayCode}) requested a temporary password reset from the sign-in screen.`,
            type: "SYSTEM",
            linkUrl: "/admin/settings",
          });
        }
      }
    }

    // Always return identical non-enumerating success message
    return NextResponse.json({
      ok: true,
      message:
        "If the provided User ID and registered phone number match an active account, a password reset request has been logged for the Veena Driving School office. Please contact or visit the office to receive your temporary password.",
    });
  } catch (err) {
    console.error("[ForgotPassword Error]", err);
    return NextResponse.json(
      { error: "Unable to submit password recovery request right now." },
      { status: 500 }
    );
  }
}
