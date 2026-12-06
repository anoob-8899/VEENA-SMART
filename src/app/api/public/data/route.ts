import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [courses, instructors, reviews, settings] = await Promise.all([
      prisma.course.findMany({ where: { isActive: true }, orderBy: { feeAmount: "asc" } }),
      prisma.instructorProfile.findMany({
        where: { isActive: true },
        include: {
          user: { select: { fullName: true, avatarUrl: true } },
          _count: { select: { students: true, bookings: true } },
        },
        orderBy: { ratingAverage: "desc" },
      }),
      prisma.instructorReview.findMany({
        where: { isModerated: false },
        take: 6,
        orderBy: { createdAt: "desc" },
        include: {
          student: { include: { user: { select: { fullName: true } } } },
          instructor: { include: { user: { select: { fullName: true } } } },
        },
      }),
      prisma.schoolSetting.findMany(),
    ]);

    return NextResponse.json({ courses, instructors, reviews, settings });
  } catch {
    return NextResponse.json({ courses: [], instructors: [], reviews: [], settings: [], databaseOffline: true });
  }
}
