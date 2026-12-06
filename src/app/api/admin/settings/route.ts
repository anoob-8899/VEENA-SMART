import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const settingsSchema = z.object({
  settings: z.record(z.string(), z.string()),
});

const POSITIVE_INT_KEYS = new Set(["h_practice_capacity", "road_practice_capacity"]);
const NON_NEGATIVE_INT_KEYS = new Set([
  "default_registration_fee",
  "voucher_min_threshold",
  "voucher_discount_amount",
]);

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const [settings, categories, courses] = await Promise.all([
      prisma.schoolSetting.findMany(),
      prisma.trainingCategoryConfig.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.course.findMany({ orderBy: { feeAmount: "asc" } }),
    ]);
    return NextResponse.json({ settings, categories, courses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
    }

    const entries = Object.entries(parsed.data.settings);
    for (const [key, rawValue] of entries) {
      const value = rawValue.trim();
      if (POSITIVE_INT_KEYS.has(key)) {
        const num = Number(value);
        if (!Number.isInteger(num) || num < 1) {
          return NextResponse.json(
            { error: `${key} must be a positive integer (>= 1).` },
            { status: 400 }
          );
        }
      }
      if (NON_NEGATIVE_INT_KEYS.has(key)) {
        const num = Number(value);
        if (!Number.isInteger(num) || num < 0) {
          return NextResponse.json(
            { error: `${key} must be a non-negative integer (>= 0).` },
            { status: 400 }
          );
        }
      }
    }

    await prisma.$transaction(
      entries.map(([key, rawValue]) => {
        const value = rawValue.trim();
        return prisma.schoolSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        });
      })
    );

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_UPDATED_SETTINGS",
      entityType: "SchoolSetting",
      details: parsed.data.settings,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
