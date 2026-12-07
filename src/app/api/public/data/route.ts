import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const PUBLIC_SETTING_KEYS = [
  "school_name",
  "school_location",
  "school_phone",
  "school_address",
  "school_email",
  "school_hours",
  "about_summary",
];

export async function GET() {
  try {
    const [courses, instructors, reviews, settings] = await Promise.all([
      prisma.course.findMany({
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          vehicleCategory: true,
          description: true,
          durationDays: true,
          hPracticeSessions: true,
          roadPracticeSessions: true,
          feeAmount: true,
        },
        orderBy: { feeAmount: "asc" },
      }),
      prisma.instructorProfile.findMany({
        where: { isActive: true },
        select: {
          id: true,
          instructorCode: true,
          experienceYears: true,
          vehicleCategories: true,
          specialisations: true,
          bio: true,
          ratingAverage: true,
          reviewCount: true,
          isAvailable: true,
          user: { select: { fullName: true, avatarUrl: true } },
          _count: { select: { students: true, bookings: true } },
        },
        orderBy: { ratingAverage: "desc" },
      }),
      prisma.instructorReview.findMany({
        where: { isModerated: false },
        take: 6,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          rating: true,
          comment: true,
          adminResponse: true,
          createdAt: true,
          student: { select: { user: { select: { fullName: true } } } },
          instructor: { select: { user: { select: { fullName: true } } } },
        },
      }),
      prisma.schoolSetting.findMany({
        where: { key: { in: PUBLIC_SETTING_KEYS } },
        select: { key: true, value: true },
      }),
    ]);

    const cleanSettings = settings
      .map((s) => ({ key: s.key, value: s.value.trim() }))
      .filter((s) => s.value.length > 0);

    return NextResponse.json({ courses, instructors, reviews, settings: cleanSettings });
  } catch {
    return NextResponse.json({ courses: [], instructors: [], reviews: [], settings: [], databaseOffline: true });
  }
}
