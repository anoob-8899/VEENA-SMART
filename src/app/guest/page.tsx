import { prisma } from "@/lib/prisma";
import { getPaymentGatewayStatus } from "@/lib/integrations/payments";
import {
  getAuthoritativePracticeFee,
  getMaxGuestBookingDateKey,
  parseGuestHoldMinutes,
} from "@/lib/guest-schedule";
import { getIstDateKey } from "@/lib/timezone";
import { GuestAppClient } from "@/components/guest/GuestAppClient";
import type { GuestInitialData } from "@/lib/guest-types";

export const dynamic = "force-dynamic";

const PUBLIC_GUEST_SETTING_KEYS = [
  "school_name",
  "school_location",
  "school_phone",
  "school_address",
  "school_email",
  "school_hours",
  "about_summary",
  "h_practice_capacity",
  "road_practice_capacity",
  "h_practice_fee",
  "road_practice_fee",
  "guest_reservation_hold_minutes",
];

function nonEmptyOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export default async function GuestPage() {
  const [settings, practiceTypes, courses, instructors, reviews] = await Promise.all([
    prisma.schoolSetting
      .findMany({
        where: { key: { in: PUBLIC_GUEST_SETTING_KEYS } },
        select: { key: true, value: true },
      })
      .catch(() => []),
    prisma.practiceType
      .findMany({
        where: { isActive: true, sessionType: { in: ["H_PRACTICE", "ROAD_PRACTICE"] } },
        select: {
          id: true,
          code: true,
          name: true,
          sessionType: true,
          description: true,
          defaultDurationMinutes: true,
          maxCapacity: true,
        },
        orderBy: { sessionType: "asc" },
      })
      .catch(() => []),
    prisma.course
      .findMany({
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
      })
      .catch(() => []),
    prisma.instructorProfile
      .findMany({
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
      })
      .catch(() => []),
    prisma.instructorReview
      .findMany({
        where: { isModerated: false },
        take: 10,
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
      })
      .catch(() => []),
  ]);

  const settingsMap = new Map(settings.map((s) => [s.key, s.value]));
  const todayKey = getIstDateKey();

  const initialData: GuestInitialData = {
    todayKey,
    maxBookingDateKey: getMaxGuestBookingDateKey(todayKey),
    holdMinutes: parseGuestHoldMinutes(settingsMap.get("guest_reservation_hold_minutes")),
    capacities: {
      H_PRACTICE: Math.max(1, Number(settingsMap.get("h_practice_capacity") ?? "1") || 1),
      ROAD_PRACTICE: Math.max(1, Number(settingsMap.get("road_practice_capacity") ?? "3") || 3),
    },
    fees: {
      H_PRACTICE: getAuthoritativePracticeFee("H_PRACTICE", settingsMap.get("h_practice_fee")),
      ROAD_PRACTICE: getAuthoritativePracticeFee("ROAD_PRACTICE", settingsMap.get("road_practice_fee")),
    },
    practiceTypes: practiceTypes
      .filter(
        (pt) => pt.sessionType === "H_PRACTICE" || pt.sessionType === "ROAD_PRACTICE"
      )
      .map((pt) => ({
        ...pt,
        sessionType: pt.sessionType as "H_PRACTICE" | "ROAD_PRACTICE",
      })),
    courses,
    instructors,
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      adminResponse: r.adminResponse,
      createdAt: r.createdAt.toISOString(),
      studentName: r.student.user.fullName,
      instructorName: r.instructor.user.fullName,
    })),
    schoolContact: {
      schoolName: nonEmptyOrNull(settingsMap.get("school_name")) ?? "Veena Driving School",
      location: nonEmptyOrNull(settingsMap.get("school_location")) ?? "Changanassery, Kerala, India",
      address: nonEmptyOrNull(settingsMap.get("school_address")),
      phone: nonEmptyOrNull(settingsMap.get("school_phone")),
      email: nonEmptyOrNull(settingsMap.get("school_email")),
      hours: nonEmptyOrNull(settingsMap.get("school_hours")),
      aboutSummary:
        nonEmptyOrNull(settingsMap.get("about_summary")) ??
        "Veena Driving School in Changanassery, Kerala provides structured, safety-first driver training for LMV, Two-Wheeler, and combined licence categories.",
    },
    paymentGateway: getPaymentGatewayStatus(),
  };

  return <GuestAppClient initialData={initialData} />;
}
