import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { generateShortCode } from "@/lib/codes";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { acquireBookingSlotLocks } from "@/lib/guest-reservations";
import { getIstDateKey, getIstDayBounds, parseIstDate } from "@/lib/timezone";

const createBookingSchema = z.object({
  studentId: z.string().optional(),
  instructorId: z.string().optional(),
  vehicleId: z.string().nullable().optional(),
  practiceSessionId: z.string().nullable().optional(),
  sessionType: z.enum(["H_PRACTICE", "ROAD_PRACTICE", "BASICS", "MOCK_TEST"]),
  scheduledDate: z.string(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  location: z.string().max(200).nullable().optional(),
  notes: z.string().max(300).optional(),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return toMinutes(s1) < toMinutes(e2) && toMinutes(s2) < toMinutes(e1);
}

class BookingConflictError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "INSTRUCTOR", "STUDENT"]);
    const url = new URL(req.url);
    const sessionType = url.searchParams.get("sessionType") ?? "";
    const status = url.searchParams.get("status") ?? "";
    const dailyStatus = url.searchParams.get("dailyStatus") ?? "";
    const dateParam = url.searchParams.get("date") ?? "";
    const instructorIdParam = url.searchParams.get("instructorId") ?? "";
    const vehicleIdParam = url.searchParams.get("vehicleId") ?? "";
    const search = url.searchParams.get("search")?.trim() ?? "";
    const pageParam = url.searchParams.get("page");
    const limitParam = url.searchParams.get("limit") ?? url.searchParams.get("pageSize");

    const isPaginated = pageParam !== null;
    const page = Math.max(1, Number(pageParam ?? "1") || 1);
    const limit = Math.min(200, Math.max(1, Number(limitParam ?? (isPaginated ? "50" : "200")) || 200));

    let scopedInstructorId: string | null = null;
    let whereScope: Record<string, unknown> = {};
    if (session.role === "INSTRUCTOR") {
      if (!session.instructorProfile?.id) {
        return NextResponse.json({ bookings: [], hQueueSummary: [], hQueueHistory: [] });
      }
      scopedInstructorId = session.instructorProfile.id;
      whereScope = { instructorId: scopedInstructorId };
    } else if (session.role === "STUDENT") {
      if (!session.studentProfile?.id) {
        return NextResponse.json({ bookings: [], hQueueSummary: [], hQueueHistory: [] });
      }
      whereScope = { studentId: session.studentProfile.id };
    }

    let dateFilter: Record<string, Date> | undefined;
    if (dateParam) {
      const parsedDate = parseIstDate(dateParam);
      if (parsedDate) {
        const bounds = getIstDayBounds(getIstDateKey(parsedDate));
        dateFilter = { gte: bounds.startUtc, lt: bounds.endUtc };
      }
    }

    // Live H-practice track occupancy & queue summary for upcoming dates (IST)
    const { startUtc: today } = getIstDayBounds(getIstDateKey());

    const bookingWhere = {
      ...whereScope,
      ...(sessionType ? { sessionType: sessionType as never } : {}),
      ...(status ? { status: status as never } : {}),
      ...(dailyStatus ? { dailyStatus: dailyStatus as never } : {}),
      ...(dateFilter ? { scheduledDate: dateFilter } : {}),
      ...(instructorIdParam && session.role === "ADMIN" ? { instructorId: instructorIdParam } : {}),
      ...(vehicleIdParam && session.role !== "STUDENT" ? { vehicleId: vehicleIdParam } : {}),
      ...(search && session.role !== "STUDENT"
        ? {
            OR: [
              { bookingCode: { contains: search, mode: "insensitive" as const } },
              { guestName: { contains: search, mode: "insensitive" as const } },
              { guestPhone: { contains: search, mode: "insensitive" as const } },
              { student: { studentCode: { contains: search, mode: "insensitive" as const } } },
              { student: { user: { fullName: { contains: search, mode: "insensitive" as const } } } },
            ],
          }
        : {}),
    };

    const [totalBookings, bookings, activeHBookings, hCapSetting, hQueueHistory] = await Promise.all([
      isPaginated ? prisma.booking.count({ where: bookingWhere }) : Promise.resolve(0),
      prisma.booking.findMany({
        where: bookingWhere,
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              user: { select: { fullName: true, phone: true } },
            },
          },
          instructor: {
            select: {
              id: true,
              instructorCode: true,
              user: { select: { fullName: true } },
            },
          },
          vehicle: { select: { id: true, registrationNumber: true, makeModel: true, status: true } },
          practiceType: { select: { name: true, defaultDurationMinutes: true } },
          attendance: { select: { id: true, status: true, acknowledgement: true, correctionNote: true } },
          queueEntry: true,
        },
        orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }, { queuePosition: "asc" }],
        ...(isPaginated ? { skip: (page - 1) * limit, take: limit } : { take: limit }),
      }),
      prisma.booking.findMany({
        where: {
          sessionType: "H_PRACTICE",
          scheduledDate: { gte: today },
          status: { in: ["CONFIRMED", "PENDING", "WAITING"] },
        },
        select: {
          id: true,
          scheduledDate: true,
          startTime: true,
          endTime: true,
          status: true,
          dailyStatus: true,
          queuePosition: true,
          studentId: true,
        },
        orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }, { queuePosition: "asc" }],
      }),
      prisma.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
      session.role === "ADMIN" || (session.role === "INSTRUCTOR" && scopedInstructorId)
        ? prisma.bookingQueue.findMany({
            where: {
              status: { in: ["PROMOTED", "CANCELLED", "EXPIRED"] },
              ...(session.role === "INSTRUCTOR" && scopedInstructorId
                ? { booking: { instructorId: scopedInstructorId } }
                : {}),
            },
            orderBy: { updatedAt: "desc" },
            take: 25,
            include: {
              student: { select: { studentCode: true, user: { select: { fullName: true } } } },
              booking: { select: { bookingCode: true, status: true, dailyStatus: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const slotMap = new Map<
      string,
      {
        scheduledDate: string;
        startTime: string;
        endTime: string;
        occupied: boolean;
        waitingCount: number;
      }
    >();

    for (const hb of activeHBookings) {
      const dateStr = getIstDateKey(hb.scheduledDate);
      const key = `${dateStr}_${hb.startTime}`;
      const existing = slotMap.get(key) ?? {
        scheduledDate: dateStr,
        startTime: hb.startTime,
        endTime: hb.endTime,
        occupied: false,
        waitingCount: 0,
      };
      if (hb.status === "CONFIRMED" || hb.status === "PENDING") {
        existing.occupied = true;
      } else if (hb.status === "WAITING") {
        existing.waitingCount += 1;
      }
      slotMap.set(key, existing);
    }

    const normalizedBookings = bookings.map((b) => ({
      ...b,
      student: b.student ?? {
        id: "",
        studentCode: "GUEST",
        user: {
          fullName: b.guestName ?? "Guest Visitor",
          phone: b.guestPhone ?? "",
          avatarUrl: null,
        },
      },
    }));

    const normalizedQueueHistory = hQueueHistory.map((h) => ({
      ...h,
      student: h.student ?? {
        studentCode: "GUEST",
        user: { fullName: "Guest Visitor" },
      },
    }));

    const effectiveTotal = isPaginated ? totalBookings : normalizedBookings.length;
    return NextResponse.json({
      bookings: normalizedBookings,
      pagination: {
        page,
        pageSize: limit,
        total: effectiveTotal,
        totalPages: Math.max(1, Math.ceil(effectiveTotal / limit)),
      },
      hPracticeCapacity: Math.max(1, Number(hCapSetting?.value ?? "1")),
      hQueueSummary: Array.from(slotMap.values()),
      hQueueHistory: normalizedQueueHistory,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(["ADMIN", "STUDENT"]);
    const body = await req.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid booking payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (toMinutes(parsed.data.endTime) <= toMinutes(parsed.data.startTime)) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400 }
      );
    }

    let targetStudentId = parsed.data.studentId;
    let targetInstructorId = parsed.data.instructorId;
    let targetVehicleId = parsed.data.vehicleId ?? null;

    if (session.role === "STUDENT") {
      const stu = await prisma.studentProfile.findUnique({ where: { userId: session.userId } });
      if (!stu) {
        return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
      }
      if (!["APPROVED", "ACTIVE"].includes(stu.status)) {
        return NextResponse.json(
          { error: "Your account must be approved by the Admin before booking sessions." },
          { status: 403 }
        );
      }
      targetStudentId = stu.id;
      targetInstructorId = stu.assignedInstructorId ?? undefined;
      // Students cannot arbitrarily pick another instructor's vehicle
      targetVehicleId = null;
    }

    if (parsed.data.practiceSessionId) {
      const ps = await prisma.practiceSession.findUnique({
        where: { id: parsed.data.practiceSessionId },
      });
      if (!ps || ps.isOperationalDuty || ps.status === "CANCELLED") {
        return NextResponse.json({ error: "Selected practice session was not found." }, { status: 404 });
      }
      targetInstructorId = targetInstructorId ?? ps.instructorId;
      targetVehicleId = targetVehicleId ?? ps.vehicleId;
    }

    if (!targetStudentId || !targetInstructorId) {
      return NextResponse.json(
        { error: "An assigned instructor is required before booking a session. Please contact the school office." },
        { status: 400 }
      );
    }

    const [studentRecord, instructorRecord] = await Promise.all([
      prisma.studentProfile.findUnique({ where: { id: targetStudentId }, select: { id: true } }),
      prisma.instructorProfile.findUnique({ where: { id: targetInstructorId }, select: { id: true, isActive: true } }),
    ]);
    if (!studentRecord) {
      return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
    }
    if (!instructorRecord || !instructorRecord.isActive) {
      return NextResponse.json({ error: "Selected instructor was not found or is inactive." }, { status: 404 });
    }

    // If no vehicle explicitly chosen, default to the instructor's primary active vehicle if available
    if (!targetVehicleId) {
      const instVehicle = await prisma.vehicle.findFirst({
        where: { assignedInstructorId: targetInstructorId, isActive: true, status: { not: "MAINTENANCE" } },
        select: { id: true },
      });
      if (instVehicle) {
        targetVehicleId = instVehicle.id;
      }
    }

    const dateObj = parseIstDate(parsed.data.scheduledDate);
    if (!dateObj) {
      return NextResponse.json({ error: "Invalid scheduledDate" }, { status: 400 });
    }

    const bookingCode = generateShortCode(`BK-${new Date().getFullYear()}`);

    // Execute inside Serializable transaction with retry to guarantee concurrency safety
    let createdBooking: Awaited<ReturnType<typeof runBookingTx>> | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        createdBooking = await runBookingTx({
          targetStudentId,
          targetInstructorId,
          targetVehicleId,
          practiceSessionId: parsed.data.practiceSessionId ?? null,
          sessionType: parsed.data.sessionType,
          dateObj,
          startTime: parsed.data.startTime,
          endTime: parsed.data.endTime,
          location: parsed.data.location?.trim() || null,
          notes: parsed.data.notes ?? null,
          bookingCode,
        });
        break;
      } catch (err) {
        if (err instanceof BookingConflictError) {
          return NextResponse.json({ error: err.message }, { status: err.status });
        }
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2034" &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }

    if (!createdBooking) {
      return NextResponse.json({ error: "Could not complete booking due to high concurrency. Please retry." }, { status: 409 });
    }

    await recordAuditLog({
      actorId: session.userId,
      actorRole: session.role,
      action: "BOOKING_CREATED",
      entityType: "Booking",
      entityId: createdBooking.id,
      details: {
        bookingCode,
        sessionType: createdBooking.sessionType,
        status: createdBooking.status,
        queuePosition: createdBooking.queuePosition,
      },
    });

    if (createdBooking.student?.user?.id) {
      const isWaiting = createdBooking.status === "WAITING";
      await dispatchNotification({
        userId: createdBooking.student.user.id,
        title: isWaiting
          ? `H-Practice Queue #${createdBooking.queuePosition}`
          : `Booking Confirmed: ${bookingCode}`,
        message: isWaiting
          ? `H-practice track is currently occupied for ${parsed.data.startTime}. You are #${createdBooking.queuePosition} in the waiting queue.`
          : `Your ${parsed.data.sessionType.replace("_", " ")} session (${bookingCode}) is confirmed for ${parsed.data.scheduledDate} at ${parsed.data.startTime}.`,
        type: "BOOKING",
        linkUrl: "/student/bookings",
      });
    }

    return NextResponse.json({ booking: createdBooking }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

async function runBookingTx(params: {
  targetStudentId: string;
  targetInstructorId: string;
  targetVehicleId: string | null;
  practiceSessionId: string | null;
  sessionType: "H_PRACTICE" | "ROAD_PRACTICE" | "BASICS" | "MOCK_TEST";
  dateObj: Date;
  startTime: string;
  endTime: string;
  location: string | null;
  notes: string | null;
  bookingCode: string;
}) {
  return prisma.$transaction(
    async (tx) => {
      const dateKey = getIstDateKey(params.dateObj);
      const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(dateKey);

      await acquireBookingSlotLocks(tx, [
        `booking-slot:${dateKey}:${params.sessionType}`,
        ...(params.sessionType !== "H_PRACTICE" ? [`booking-day-instructors:${dateKey}`] : []),
      ]);

      // 1. Prevent duplicate or overlapping active booking for the same student on that date
      const studentDayBookings = await tx.booking.findMany({
        where: {
          studentId: params.targetStudentId,
          scheduledDate: { gte: dayStart, lt: dayEnd },
          status: { in: ["PENDING", "CONFIRMED", "WAITING"] },
        },
        select: { id: true, startTime: true, endTime: true, sessionType: true },
      });

      const studentOverlap = studentDayBookings.find((b) =>
        timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
      );
      if (studentOverlap) {
        throw new BookingConflictError(
          "You already have an active booking or queue entry overlapping this time slot.",
          409
        );
      }

      // 2. Load capacity settings and practice type
      const [hCapSetting, rCapSetting, practiceType] = await Promise.all([
        tx.schoolSetting.findUnique({ where: { key: "h_practice_capacity" } }),
        tx.schoolSetting.findUnique({ where: { key: "road_practice_capacity" } }),
        tx.practiceType.findUnique({
          where: { sessionType: params.sessionType },
          select: { id: true, defaultDurationMinutes: true },
        }),
      ]);

      const hCapacity = Math.max(1, Number(hCapSetting?.value ?? "1"));
      const roadCapacity = Math.max(1, Number(rCapSetting?.value ?? "3"));

      // 3. Check all active bookings on that date for overlap
      const dayBookings = await tx.booking.findMany({
        where: {
          scheduledDate: { gte: dayStart, lt: dayEnd },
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
          practiceSessionId: true,
        },
      });

      let status: "CONFIRMED" | "WAITING" | "PENDING" = "CONFIRMED";
      let queuePosition: number | null = null;

      if (params.sessionType === "H_PRACTICE") {
        const overlappingActiveH = dayBookings.filter(
          (b) =>
            b.sessionType === "H_PRACTICE" &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
        );

        if (overlappingActiveH.length >= hCapacity) {
          const waitingH = dayBookings.filter(
            (b) =>
              b.sessionType === "H_PRACTICE" &&
              b.status === "WAITING" &&
              timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
          );
          const maxPos = waitingH.reduce((max, b) => Math.max(max, b.queuePosition ?? 0), 0);
          status = "WAITING";
          queuePosition = maxPos + 1;
        }
      } else {
        // Road practice / Basics / Mock test: check capacity + instructor/vehicle conflicts
        const overlappingSameType = dayBookings.filter(
          (b) =>
            b.sessionType === params.sessionType &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
        );

        if (params.sessionType === "ROAD_PRACTICE" && overlappingSameType.length >= roadCapacity) {
          throw new BookingConflictError(
            `Road-practice slot is at full capacity (${roadCapacity}). Please choose another time slot.`,
            409
          );
        }

        // Prevent conflicting instructor assignment (unless sharing the exact same PracticeSession)
        const instructorConflict = dayBookings.find(
          (b) =>
            b.instructorId === params.targetInstructorId &&
            (b.status === "CONFIRMED" || b.status === "PENDING") &&
            (!params.practiceSessionId || b.practiceSessionId !== params.practiceSessionId) &&
            timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
        );
        if (instructorConflict) {
          throw new BookingConflictError(
            "Your assigned instructor is already scheduled for another session during this time slot. Please choose another time.",
            409
          );
        }

        // Prevent conflicting vehicle assignment (unless sharing the exact same PracticeSession)
        if (params.targetVehicleId) {
          const vehicleConflict = dayBookings.find(
            (b) =>
              b.vehicleId === params.targetVehicleId &&
              (b.status === "CONFIRMED" || b.status === "PENDING") &&
              (!params.practiceSessionId || b.practiceSessionId !== params.practiceSessionId) &&
              timesOverlap(params.startTime, params.endTime, b.startTime, b.endTime)
          );
          if (vehicleConflict) {
            throw new BookingConflictError(
              "The assigned training vehicle is already reserved for another session during this time slot.",
              409
            );
          }
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingCode: params.bookingCode,
          studentId: params.targetStudentId,
          instructorId: params.targetInstructorId,
          vehicleId: params.targetVehicleId,
          practiceTypeId: practiceType?.id ?? null,
          practiceSessionId: params.practiceSessionId,
          sessionType: params.sessionType,
          scheduledDate: params.dateObj,
          startTime: params.startTime,
          endTime: params.endTime,
          status,
          dailyStatus: status === "WAITING" ? "WAITING" : "SCHEDULED",
          queuePosition,
          location: params.location,
          notes: params.notes,
          ...(status === "WAITING" && queuePosition !== null
            ? {
                queueEntry: {
                  create: {
                    studentId: params.targetStudentId,
                    practiceTypeId: practiceType?.id ?? null,
                    scheduledDate: params.dateObj,
                    startTime: params.startTime,
                    position: queuePosition,
                    status: "WAITING",
                  },
                },
              }
            : {}),
        },
        include: {
          student: { include: { user: { select: { id: true, fullName: true } } } },
          instructor: { include: { user: { select: { id: true, fullName: true } } } },
          vehicle: { select: { id: true, registrationNumber: true, makeModel: true } },
        },
      });

      return booking;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}
