import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession, requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createReviewSchema = z.object({
  instructorId: z.string(),
  bookingId: z.string().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(5).max(1000),
});

export async function GET(req: Request) {
  try {
    const session = await getSession();
    const url = new URL(req.url);
    const instructorId = url.searchParams.get("instructorId") ?? "";

    const reviews = await prisma.instructorReview.findMany({
      where: {
        ...(instructorId ? { instructorId } : {}),
        ...(session?.role === "ADMIN" ? {} : { isModerated: false }),
      },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        instructor: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ reviews });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["STUDENT"]);
    const body = await req.json();
    const parsed = createReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review submission" }, { status: 400 });
    }

    const stu = await prisma.studentProfile.findUnique({ where: { userId: session.userId } });
    if (!stu) return NextResponse.json({ error: "Student profile not found" }, { status: 404 });

    if (parsed.data.bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: parsed.data.bookingId },
        select: { studentId: true, instructorId: true },
      });
      if (!booking) {
        return NextResponse.json({ error: "Booking not found." }, { status: 404 });
      }
      if (booking.studentId !== stu.id || booking.instructorId !== parsed.data.instructorId) {
        return NextResponse.json(
          { error: "You can only review your own eligible booking with this instructor." },
          { status: 403 }
        );
      }
    }

    // Eligibility check: Student must have attended at least one eligible session with this instructor
    const attended = await prisma.attendanceRecord.findFirst({
      where: {
        studentId: stu.id,
        instructorId: parsed.data.instructorId,
        status: { in: ["PRESENT", "LATE"] },
      },
    });

    if (!attended) {
      return NextResponse.json(
        { error: "Only students who have attended an eligible session with this instructor can submit a review." },
        { status: 403 }
      );
    }

    const reviewPeriod = parsed.data.bookingId ? `booking:${parsed.data.bookingId}` : new Date().toISOString().slice(0, 7);

    const existing = await prisma.instructorReview.findUnique({
      where: {
        instructorId_studentId_reviewPeriod: {
          instructorId: parsed.data.instructorId,
          studentId: stu.id,
          reviewPeriod,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "You have already submitted a review for this eligible session/period." },
        { status: 409 }
      );
    }

    const review = await prisma.instructorReview.create({
      data: {
        instructorId: parsed.data.instructorId,
        studentId: stu.id,
        bookingId: parsed.data.bookingId ?? null,
        reviewPeriod,
        rating: parsed.data.rating,
        comment: parsed.data.comment.trim(),
      },
    });

    const stats = await prisma.instructorReview.aggregate({
      where: { instructorId: parsed.data.instructorId, isModerated: false },
      _avg: { rating: true },
      _count: { id: true },
    });

    await prisma.instructorProfile.update({
      where: { id: parsed.data.instructorId },
      data: {
        ratingAverage: Number((stats._avg.rating ?? 0).toFixed(2)),
        reviewCount: stats._count.id,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "INSTRUCTOR_REVIEW_SUBMITTED",
      entityType: "InstructorReview",
      entityId: review.id,
      details: { instructorId: parsed.data.instructorId, rating: parsed.data.rating },
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
