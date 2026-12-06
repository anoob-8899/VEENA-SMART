import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const courseSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(3),
  vehicleCategory: z.enum(["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"]),
  description: z.string().min(5),
  durationDays: z.number().int().positive(),
  hPracticeSessions: z.number().int().min(0),
  roadPracticeSessions: z.number().int().min(0),
  feeAmount: z.number().int().positive(),
});

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const courses = await prisma.course.findMany({ orderBy: { feeAmount: "asc" } });
    return NextResponse.json({ courses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = courseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid course payload" }, { status: 400 });
    }

    const course = await prisma.course.create({ data: parsed.data });
    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_CREATED_COURSE",
      entityType: "Course",
      entityId: course.id,
      details: { code: course.code, name: course.name },
    });

    return NextResponse.json({ course }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
