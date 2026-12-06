import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const upsertPracticeTypeSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  sessionType: z.enum(["H_PRACTICE", "ROAD_PRACTICE", "BASICS", "MOCK_TEST"]),
  description: z.string().optional(),
  defaultDurationMinutes: z.number().int().min(15).max(240).default(45),
  maxCapacity: z.number().int().min(1).max(20).default(1),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const practiceTypes = await prisma.practiceType.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ practiceTypes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = upsertPracticeTypeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid practice type payload" }, { status: 400 });
    }

    const practiceType = await prisma.practiceType.upsert({
      where: { sessionType: parsed.data.sessionType },
      update: {
        code: parsed.data.code.toUpperCase().trim(),
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() ?? null,
        defaultDurationMinutes: parsed.data.defaultDurationMinutes,
        maxCapacity: parsed.data.maxCapacity,
        isActive: parsed.data.isActive,
      },
      create: {
        code: parsed.data.code.toUpperCase().trim(),
        name: parsed.data.name.trim(),
        sessionType: parsed.data.sessionType,
        description: parsed.data.description?.trim() ?? null,
        defaultDurationMinutes: parsed.data.defaultDurationMinutes,
        maxCapacity: parsed.data.maxCapacity,
        isActive: parsed.data.isActive,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "PRACTICE_TYPE_SAVED",
      entityType: "PracticeType",
      entityId: practiceType.id,
      details: { code: practiceType.code, sessionType: practiceType.sessionType },
    });

    return NextResponse.json({ practiceType }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
