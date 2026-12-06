import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const progressSchema = z.object({
  studentId: z.string(),
  categoryId: z.string(),
  score: z.number().int().min(0).max(100),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]),
  remarks: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId");

    const categories = await prisma.trainingCategoryConfig.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    let targetStudentId = studentId;
    if (session.role === "STUDENT") {
      const stu = await prisma.studentProfile.findUnique({ where: { userId: session.userId } });
      targetStudentId = stu?.id ?? null;
    } else if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({ where: { userId: session.userId } });
      if (!inst) {
        return NextResponse.json({ error: "Instructor profile missing" }, { status: 403 });
      }
      if (targetStudentId) {
        const stu = await prisma.studentProfile.findUnique({
          where: { id: targetStudentId },
          select: { assignedInstructorId: true },
        });
        if (!stu || stu.assignedInstructorId !== inst.id) {
          return NextResponse.json(
            { error: "You can only view progress for your assigned students." },
            { status: 403 }
          );
        }
      }
    }

    const records = targetStudentId
      ? await prisma.studentProgress.findMany({
          where: { studentId: targetStudentId },
          include: { category: true, instructor: { include: { user: { select: { fullName: true } } } } },
        })
      : [];

    return NextResponse.json({ categories, records });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR"]);
    const body = await req.json();
    const parsed = progressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid progress payload" }, { status: 400 });
    }

    let instructorId: string | undefined;
    if (session.role === "INSTRUCTOR") {
      const inst = await prisma.instructorProfile.findUnique({ where: { userId: session.userId } });
      if (!inst) return NextResponse.json({ error: "Instructor profile missing" }, { status: 403 });
      const stu = await prisma.studentProfile.findUnique({ where: { id: parsed.data.studentId } });
      if (!stu || stu.assignedInstructorId !== inst.id) {
        return NextResponse.json({ error: "You can only update progress for your assigned students." }, { status: 403 });
      }
      instructorId = inst.id;
    } else {
      const stu = await prisma.studentProfile.findUnique({ where: { id: parsed.data.studentId } });
      instructorId = stu?.assignedInstructorId ?? undefined;
      if (!instructorId) {
        const firstInst = await prisma.instructorProfile.findFirst();
        instructorId = firstInst?.id;
      }
    }

    if (!instructorId) {
      return NextResponse.json({ error: "No instructor available to associate with progress record" }, { status: 400 });
    }

    const record = await prisma.studentProgress.upsert({
      where: {
        studentId_categoryId: {
          studentId: parsed.data.studentId,
          categoryId: parsed.data.categoryId,
        },
      },
      update: {
        score: parsed.data.score,
        status: parsed.data.status,
        remarks: parsed.data.remarks ?? null,
        instructorId,
      },
      create: {
        studentId: parsed.data.studentId,
        categoryId: parsed.data.categoryId,
        instructorId,
        score: parsed.data.score,
        status: parsed.data.status,
        remarks: parsed.data.remarks ?? null,
      },
    });

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "TRAINING_PROGRESS_UPDATED",
      entityType: "StudentProgress",
      entityId: record.id,
      details: parsed.data,
    });

    return NextResponse.json({ record });
  } catch (err) {
    return handleApiError(err);
  }
}
