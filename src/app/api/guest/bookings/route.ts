import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateShortCode } from "@/lib/codes";
import { checkRateLimit } from "@/lib/rate-limit";
import { dispatchNotification } from "@/lib/integrations/notifications";

const guestBookingSchema = z.object({
  guestName: z.string().trim().min(2, "Full name is required").max(120),
  guestPhone: z.string().trim().min(8, "Valid phone number is required").max(20),
  guestEmail: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
  sessionType: z.enum(["H_PRACTICE", "ROAD_PRACTICE"]),
  scheduledDate: z.string().min(8),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  instructorId: z.string().optional().or(z.literal("")),
  practiceSessionId: z.string().optional().or(z.literal("")),
  notes: z.string().trim().max(300).optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

function normalizePhoneTail(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function getClientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

class GuestBookingError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`guest-lookup:${ip}`, 25, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many lookup attempts. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const url = new URL(req.url);
    const bookingCode = url.searchParams.get("bookingCode")?.trim().toUpperCase() ?? "";
    const phone = url.searchParams.get("phone")?.trim() ?? "";

    if (!bookingCode || !phone) {
      return NextResponse.json(
        { error: "Both booking reference code and phone number are required." },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findFirst({
      where: { bookingCode, isGuest: true },
      select: {
        id: true,
        bookingCode: true,
        isGuest: true,
        guestName: true,
        guestPhone: true,
        guestEmail: true,
        sessionType: true,
        scheduledDate: true,
        startTime: true,
        endTime: true,
        status: true,
        dailyStatus: true,
        queuePosition: true,
        notes: true,
        createdAt: true,
        instructor: { select: { instructorCode: true, user: { select: { fullName: true } } } },
        vehicle: { select: { registrationNumber: true, makeModel: true } },
        payments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            receiptNumber: true,
            amountPaid: true,
            totalCourseFee: true,
            paymentMethod: true,
            transactionRef: true,
            status: true,
            paymentDate: true,
          },
        },
      },
    });

    if (!booking || normalizePhoneTail(booking.guestPhone ?? "") !== normalizePhoneTail(phone)) {
      return NextResponse.json(
        { error: "No guest booking matched that reference code and phone number." },
        { status: 404 }
      );
    }

    return NextResponse.json({ booking });
  } catch (err) {
    console.error("[Guest Booking Lookup Error]", err);
    return NextResponse.json({ error: "Unable to look up booking." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`guest-book:${ip}`, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many booking requests. Try again in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = guestBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking details.", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const phoneTail = normalizePhoneTail(parsed.data.guestPhone);
    if (phoneTail.length < 8) {
      return NextResponse.json({ error: "Please enter a valid 10-digit mobile number." }, { status: 400 });
    }

    if (toMinutes(parsed.data.startTime) >= toMinutes(parsed.data.endTime)) {
      return NextResponse.json({ error: "End time must be after start time." }, { status: 400 });
    }

    const dateObj = new Date(parsed.data.scheduledDate);
    if (Number.isNaN(dateObj.getTime())) {
      return NextResponse.json({ error: "Invalid scheduled date." }, { status: 400 });
    }
    dateObj.setHours(0, 0, 0, 0);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    if (dateObj < todayStart) {
      return NextResponse.json({ error: "Cannot book a past date." }, { status: 400 });
    }

    let targetInstructorId = parsed.data.instructorId?.trim() || "";
    if (!targetInstructorId) {
      const defaultInstructor = await prisma.instructorProfile.findFirst({
        where: { isActive: true, isAvailable: true },
        orderBy: { instructorCode: "asc" },
        select: { id: true },
      });
      if (!defaultInstructor) {
        return NextResponse.json({ error: "No active instructors are currently available." }, { status: 400 });
      }
      targetInstructorId = defaultInstructor.id;
    } else {
      const inst = await prisma.instructorProfile.findFirst({
        where: { id: targetInstructorId, isActive: true },
        select: { id: true },
      });
      if (!inst) {
        return NextResponse.json({ error: "Selected instructor is unavailable." }, { status: 404 });
      }
    }

    const instVehicle = await prisma.vehicle.findFirst({
      where: { assignedInstructorId: targetInstructorId, isActive: true, status: { not: "MAINTENANCE" } },
      select: { id: true },
    });

    const bookingCode = generateShortCode(`BK-${new Date().getFullYear()}`);
    const normalizedPhone = parsed.data.guestPhone.trim();

    let createdBooking: Awaited<ReturnType<typeof runGuestBookingTx>> | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        createdBooking = await runGuestBookingTx({
          guestName: parsed.data.guestName.trim(),
          guestPhone: normalizedPhone,
          phoneTail,
          guestEmail: parsed.data.guestEmail?.trim().toLowerCase() || null,
          instructorId: targetInstructorId,
          vehicleId: instVehicle?.id ?? null,
          practiceSessionId: parsed.data.practiceSessionId?.trim() || null,
          sessionType: parsed.data.sessionType,
          dateObj,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          notes: parsed.data.notes?.trim() || null,
          bookingCode,
        });
        break;
      } catch (err) {
        if (err instanceof GuestBookingError) {
          return NextResponse.json({ error: err.message }, { status: err.status });
        }
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034" && attempt < 2) {
          continue;
        }
        throw err;
      }
    }

    if (!createdBooking) {
      return NextResponse.json(
        { error: "Could not complete booking due to high concurrency. Please retry." },
        { status: 409 }
      );
    }

    const feeKey = parsed.data.sessionType === "H_PRACTICE" ? "h_practice_fee" : "road_practice_fee";
    const feeSetting = await prisma.schoolSetting.findUnique({ where: { key: feeKey } });
    const feeAmount = Math.max(
      100,
      Number(feeSetting?.value ?? (parsed.data.sessionType === "H_PRACTICE" ? "500" : "600"))
    );

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    for (const admin of admins) {
      await dispatchNotification({
        userId: admin.id,
        title: `New Guest Booking: ${bookingCode}`,
        message: `${parsed.data.guestName.trim()} (${normalizedPhone}) booked ${parsed.data.sessionType.replace("_", " ")} for ${parsed.data.scheduledDate} ${parsed.data.startTime}-${parsed.data.endTime}.`,
        type: "BOOKING",
        linkUrl: "/admin/bookings",
      });
    }

    return NextResponse.json({ booking: createdBooking, feeAmount }, { status: 201 });
  } catch (err) {
    console.error("[Guest Booking Error]", err);
    return NextResponse.json({ error: "Unable to create guest booking." }, { status: 500 });
  }
}

async function runGuestBookingTx(params: {
  guestName: string;
  guestPhone: string;
  phoneTail: string;
  guestEmail: string | null;
  instructorId: string;
  vehicleId: string | null;
  practiceSessionId: string | null;
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE";
  dateObj: Date;
  startTime: string;
  endTime: string;
  notes: string | null;
  bookingCode: string;
}) {
  return prisma.$transaction(
    async (tx) => {
      let resolvedDate = params.dateObj;
      let resolvedStart = params.startTime;
      let resolvedEnd = params.endTime;
      let resolvedInstructorId = params.instructorId;
      let resolvedVehicleId = params.vehicleId;

      if (params.practiceSessionId) {
        const ps = await tx.practiceSession.findUnique({
          where: { id: params.practiceSessionId },
          include: {
            practiceType: { select: { sessionType: true } },
            bookings: {
              where: { status: { in: ["CONFIRMED", "PENDING", "WAITING"] } },
              select: { id: true },
            },
          },
        });
        if (!ps || ps.isOperationalDuty || ps.status === "CANCELLED" || !ps.practiceType) {
          throw new GuestBookingError("Selected scheduled practice session is no longer available.", 404);
        }
        if (ps.practiceType.sessionType !== params.sessionType) {
          throw new GuestBookingError("Practice session type mismatch.", 400);
        }
        if (ps.bookings.length >= ps.capacity) {
          throw new GuestBookingError("Selected practice session has reached full capacity.", 409);
        }
        resolvedDate = new Date(ps.scheduledDate);
        resolvedDate.setHours(0, 0, 0, 0);
        resolvedStart = ps.startTime;
        resolvedEnd = ps.endTime;
        resolvedInstructorId = ps.instructorId;
        resolvedVehicleId = ps.vehicleId ?? params.vehicleId;
      }

      // Prevent duplicate guest booking for the same phone on overlapping date/time
      const sameDayGuestBookings = await tx.booking.findMany({
        where: {
          isGuest: true,
          scheduledDate: resolvedDate,
          status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
        },
        select: { id: true, guestPhone: true, startTime: true, endTime: true },
      });

      const dup = sameDayGuestBookings.find(
        (b) =>
          normalizePhoneTail(b.guestPhone ?? "") === params.phoneTail &&
          timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
      );
      if (dup) {
        throw new GuestBookingError(
          "You already have an active booking for this phone number overlapping that time slot.",
          409
        );
      }

      const [hCapSetting, rCapSetting, practiceType, dayBookings] = await Promise.all([
        tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
        tx.schoolSetting.findUnique({ where: { key: "road_practice_capacity" } }),
        tx.practiceType.findUnique({
          where: { sessionType: params.sessionType },
          select: { id: true },
        }),
        tx.booking.findMany({
          where: {
            scheduledDate: resolvedDate,
            status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
          },
          select: {
            id: true,
            sessionType: true,
            startTime: true,
            endTime: true,
            status: true,
            queuePosition: true,
            instructorId: true,
            vehicleId: true,
          },
        }),
      ]);

      const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
      const roadCapacity = Math.max(1, Number(rCapSetting?.value ?? "3"));

      let status: "PENDING" | "WAITING" = "PENDING";
      let queuePosition: number | null = null;

      if (params.sessionType === "H_PRACTICE") {
        const overlappingActiveH = dayBookings.filter(
          (b) =>
            b.sessionType === "H_PRACTICE" &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
        );

        if (overlappingActiveH.length >= hCapacity) {
          const waitingH = dayBookings.filter(
            (b) =>
              b.sessionType === "H_PRACTICE" &&
              b.status === "WAITING" &&
              timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
          );
          status = "WAITING";
          queuePosition =
            waitingH.reduce((max, b) => Math.max(max, b.queuePosition ?? 0), 0) + 1;
        }
      } else {
        const overlappingActiveRoad = dayBookings.filter(
          (b) =>
            b.sessionType === "ROAD_PRACTICE" &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
        );
        if (overlappingActiveRoad.length >= roadCapacity) {
          throw new GuestBookingError(
            `All ${roadCapacity} road practice slots are occupied for ${resolvedStart}-${resolvedEnd}. Please choose another slot.`,
            409
          );
        }

        const instructorConflict = dayBookings.find(
          (b) =>
            b.instructorId === resolvedInstructorId &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
        );
        if (instructorConflict) {
          throw new GuestBookingError(
            "Selected instructor already has an overlapping session at this time. Choose another instructor or slot.",
            409
          );
        }

        if (resolvedVehicleId) {
          const vehicleConflict = dayBookings.find(
            (b) =>
              b.vehicleId === resolvedVehicleId &&
              (b.status === "CONFIRMED" || b.status === "PENDING") &&
              timesOverlap(resolvedStart, resolvedEnd, b.startTime, b.endTime)
          );
          if (vehicleConflict) {
            throw new GuestBookingError(
              "The assigned training vehicle is already booked for this time slot.",
              409
            );
          }
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingCode: params.bookingCode,
          studentId: null,
          isGuest: true,
          guestName: params.guestName,
          guestPhone: params.guestPhone,
          guestEmail: params.guestEmail,
          instructorId: resolvedInstructorId,
          vehicleId: resolvedVehicleId,
          practiceTypeId: practiceType?.id ?? null,
          practiceSessionId: params.practiceSessionId,
          sessionType: params.sessionType,
          scheduledDate: resolvedDate,
          startTime: resolvedStart,
          endTime: resolvedEnd,
          status,
          dailyStatus: status === "WAITING" ? "WAITING" : "SCHEDULED",
          queuePosition,
          notes: params.notes,
        },
        select: {
          id: true,
          bookingCode: true,
          isGuest: true,
          guestName: true,
          guestPhone: true,
          guestEmail: true,
          sessionType: true,
          scheduledDate: true,
          startTime: true,
          endTime: true,
          status: true,
          dailyStatus: true,
          queuePosition: true,
          instructor: { select: { instructorCode: true, user: { select: { fullName: true } } } },
          vehicle: { select: { registrationNumber: true, makeModel: true } },
        },
      });

      if (status === "WAITING" && queuePosition !== null) {
        await tx.bookingQueue.create({
          data: {
            bookingId: booking.id,
            studentId: null,
            practiceTypeId: practiceType?.id ?? null,
            scheduledDate: resolvedDate,
            startTime: resolvedStart,
            position: queuePosition,
            status: "WAITING",
          },
        });
      }

      return booking;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}
