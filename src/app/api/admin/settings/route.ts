import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, withDbRetry } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";

const settingsSchema = z.object({
  settings: z.record(z.string(), z.string()),
});

const ALLOWED_SETTING_KEYS = new Set([
  "school_name",
  "school_location",
  "school_phone",
  "school_email",
  "school_address",
  "school_hours",
  "about_summary",
  "h_practice_capacity",
  "road_practice_capacity",
  "h_practice_fee",
  "road_practice_fee",
  "guest_reservation_hold_minutes",
  "default_registration_fee",
  "voucher_min_threshold",
  "voucher_discount_amount",
  "demo_tracking_enabled",
]);

const INT_RANGES: Record<string, { min: number; max: number; label: string }> = {
  h_practice_capacity: { min: 1, max: 50, label: "H-Practice capacity" },
  road_practice_capacity: { min: 1, max: 50, label: "Road-Practice capacity" },
  h_practice_fee: { min: 100, max: 50000, label: "H-Practice fee" },
  road_practice_fee: { min: 100, max: 50000, label: "Road-Practice fee" },
  guest_reservation_hold_minutes: { min: 15, max: 1440, label: "Guest reservation hold window" },
  default_registration_fee: { min: 0, max: 500000, label: "Default registration fee" },
  voucher_min_threshold: { min: 0, max: 500000, label: "Voucher minimum threshold" },
  voucher_discount_amount: { min: 0, max: 500000, label: "Voucher discount amount" },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_RE = /^[+\d\s\-()]+$/;

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const [settings, categories, courses] = await withDbRetry(
      () =>
        Promise.all([
          prisma.schoolSetting.findMany(),
          prisma.trainingCategoryConfig.findMany({ orderBy: { sortOrder: "asc" } }),
          prisma.course.findMany({ orderBy: { feeAmount: "asc" } }),
        ]),
      { maxRetries: 2, baseDelayMs: 150, label: "adminSettings.get" }
    );
    return NextResponse.json({ settings, categories, courses });
  } catch (err) {
    return handleApiError(err, { route: "/api/admin/settings" });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await req.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
    }

    const entries = Object.entries(parsed.data.settings);
    const sanitizedEntries: Array<[string, string]> = [];

    for (const [key, rawValue] of entries) {
      if (!ALLOWED_SETTING_KEYS.has(key)) {
        return NextResponse.json(
          { error: `Unknown or unsupported setting key: ${key}` },
          { status: 400 }
        );
      }

      const value = rawValue.trim();

      if (key in INT_RANGES) {
        const range = INT_RANGES[key];
        const num = Number(value);
        if (!Number.isInteger(num) || num < range.min || num > range.max) {
          return NextResponse.json(
            { error: `${range.label} must be a whole number between ${range.min} and ${range.max}.` },
            { status: 400 }
          );
        }
        sanitizedEntries.push([key, String(num)]);
        continue;
      }

      if (key === "school_phone") {
        if (value.length > 0) {
          const digits = value.replace(/\D/g, "");
          if (value.length > 20 || !PHONE_CHARS_RE.test(value) || digits.length < 7 || digits.length > 15) {
            return NextResponse.json(
              { error: "School phone must be a valid telephone number (7–15 digits)." },
              { status: 400 }
            );
          }
        }
        sanitizedEntries.push([key, value]);
        continue;
      }

      if (key === "school_email") {
        if (value.length > 0 && (value.length > 120 || !EMAIL_RE.test(value))) {
          return NextResponse.json(
            { error: "School email must be a valid email address." },
            { status: 400 }
          );
        }
        sanitizedEntries.push([key, value]);
        continue;
      }

      if (key === "school_address") {
        if (value.length > 300) {
          return NextResponse.json(
            { error: "School address must be 300 characters or fewer." },
            { status: 400 }
          );
        }
        sanitizedEntries.push([key, value]);
        continue;
      }

      if (key === "school_hours") {
        if (value.length > 200) {
          return NextResponse.json(
            { error: "Operating hours must be 200 characters or fewer." },
            { status: 400 }
          );
        }
        sanitizedEntries.push([key, value]);
        continue;
      }

      if ((key === "school_name" || key === "school_location") && value.length === 0) {
        return NextResponse.json(
          { error: `${key.replace(/_/g, " ")} cannot be empty.` },
          { status: 400 }
        );
      }

      if (value.length > 500) {
        return NextResponse.json(
          { error: `${key} exceeds maximum length (500 characters).` },
          { status: 400 }
        );
      }

      sanitizedEntries.push([key, value]);
    }

    await prisma.$transaction(
      sanitizedEntries.map(([key, value]) =>
        prisma.schoolSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        })
      )
    );

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "ADMIN_UPDATED_SETTINGS",
      entityType: "SchoolSetting",
      details: Object.fromEntries(sanitizedEntries),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
