import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const createPracticeSessionSchema = z.object({
  practiceTypeId: z.string(),
  instructorId: z.string(),
  vehicleId: z.string().nullable().optional(),
  scheduledDate: z.string(),
  startTime: z.string().min(4),
  endTime: z.string().min(4),
  capacity: z.number().int().min(1).max(20).optional(),
  notes: z.string().optional(),
});

export async function GET() {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    let whereScope: Record<string, unknown> = {};

    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({ where: { userId: session.userId } });
      if (!inst) return NextResponse.json({ practiceSessions: [] });
      whereScope = { instructorId: inst.id };
    }

    const practiceSessions = await prisma.practiceSession.findMany({
      where: whereScope,
      include: {
        practiceType: true,
        instructor: { include: { user: { select: { fullName: true } } } },
        vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
        bookings: {
          where: { status: { in: ["CONFIRMED", "PENDING", "WAITING"] } },
          select: { id: true, status: true },
        },
        _count: { select: { bookings: true } },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
    });

    return NextResponse.json({ practiceSessions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = createPracticeSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid practice session payload" }, { status: 400 });
    }

    const practiceType = await prisma.practiceType.findUnique({
      where: { id: parsed.data.practiceTypeId },
    });
    if (!practiceType) {
      return NextResponse.json({ error: "Practice type not found." }, { status: 404 });
    }

    const dateObj = new Date(parsed.data.scheduledDate);
    if (Number.isNaN(dateObj.getTime())) {
      return NextResponse.json({ error: "Invalid scheduledDate" }, { status: 400 });
    }
    dateObj.setHours(0, 0, 0, 0);

    const practiceSession = await prisma.practiceSession.create({
      data: {
        sessionCode: generateShortCode("PS"),
        practiceTypeId: practiceType.id,
        instructorId: parsed.data.instructorId,
        vehicleId: parsed.data.vehicleId ?? null,
        scheduledDate: dateObj,
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        capacity: parsed.data.capacity ?? practiceType.maxCapacity,
        notes: parsed.data.notes ?? null,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PRACTICE_SESSION_CREATED",
      entityType: "PracticeSession",
      entityId: practiceSession.id,
      details: { sessionCode: practiceSession.sessionCode, practiceTypeId: practiceType.id },
    });

    return NextResponse.json({ practiceSession }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
