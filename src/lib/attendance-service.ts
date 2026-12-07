import {
  Prisma,
  type AttendanceStatus,
  type Role,
  type VehicleCategory,
} from "@prisma/client";
import { prisma } from "./prisma";
import { recordAuditLog } from "./audit";
import { dispatchNotification } from "./integrations/notifications";
import { buildStudentProfileCardData } from "./portal/student-profile-card";
import type {
  AttendanceCardPayload,
  AttendanceCardRecord,
  AttendanceStatusValue,
  AttendanceVehicleCategoryValue,
} from "./portal/attendance";
import { getIstDateKey, getIstDayBounds, parseIstDate } from "./timezone";

export class AttendanceServiceError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isCreditAttendanceStatus(status: AttendanceStatus | string): boolean {
  return status === "PRESENT" || status === "LATE";
}

export function computeStudentAllocatedClasses(
  course: { hPracticeSessions?: number | null; roadPracticeSessions?: number | null } | null | undefined,
  additionalClasses?: number | null
): { baseAllocatedClasses: number; additionalClasses: number; totalAllocatedClasses: number } {
  const baseAllocatedClasses = Math.max(
    0,
    (course?.hPracticeSessions ?? 0) + (course?.roadPracticeSessions ?? 0)
  );
  const safeAdditional = Math.max(0, additionalClasses ?? 0);
  return {
    baseAllocatedClasses,
    additionalClasses: safeAdditional,
    totalAllocatedClasses: baseAllocatedClasses + safeAdditional,
  };
}

export function resolveAttendanceVehicleCategory(
  courseCategory: VehicleCategory | null | undefined,
  requestedCategory?: AttendanceVehicleCategoryValue | null
): AttendanceVehicleCategoryValue | null {
  if (!courseCategory) {
    return requestedCategory ?? null;
  }
  switch (courseCategory) {
    case "TWO_WHEELER":
      if (requestedCategory && requestedCategory !== "TWO_WHEELER") {
        throw new AttendanceServiceError(
          "This student is enrolled in a Two-Wheeler course.",
          400,
          "INVALID_VEHICLE_CATEGORY"
        );
      }
      return "TWO_WHEELER";
    case "LMV":
      if (requestedCategory && requestedCategory !== "LMV") {
        throw new AttendanceServiceError(
          "This student is enrolled in a Four-Wheeler (LMV) course.",
          400,
          "INVALID_VEHICLE_CATEGORY"
        );
      }
      return "LMV";
    case "HEAVY":
      if (requestedCategory && requestedCategory !== "HEAVY") {
        throw new AttendanceServiceError(
          "This student is enrolled in a Heavy Vehicle course.",
          400,
          "INVALID_VEHICLE_CATEGORY"
        );
      }
      return "HEAVY";
    case "LMV_MCWG":
      if (requestedCategory && requestedCategory !== "TWO_WHEELER" && requestedCategory !== "LMV") {
        throw new AttendanceServiceError(
          "Combined course attendance must specify Two Wheeler or Four Wheeler (LMV).",
          400,
          "INVALID_VEHICLE_CATEGORY"
        );
      }
      return requestedCategory ?? "LMV";
    default:
      return requestedCategory ?? null;
  }
}

export async function acquireAttendanceStudentLock(
  tx: Prisma.TransactionClient,
  studentId: string
): Promise<void> {
  const lockKey = `attendance-student:${studentId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)`;
}

async function runSerializableAttendanceTx<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2034" && attempt < 2) {
          continue;
        }
        if (err.code === "P2002") {
          throw new AttendanceServiceError(
            "Attendance for this class slot has already been recorded. Refreshing your card.",
            409,
            "DUPLICATE_ATTENDANCE"
          );
        }
      }
      throw err;
    }
  }
  throw new AttendanceServiceError(
    "Concurrent attendance update detected. Please try again.",
    409,
    "CONCURRENCY_CONFLICT"
  );
}

export interface AggregatedAttendanceSummary {
  completed: number;
  twoWheeler: number;
  fourWheeler: number;
  heavy: number;
  lastDate: Date | null;
}

export async function getAggregatedAttendanceCounts(
  studentIds: string[]
): Promise<Map<string, AggregatedAttendanceSummary>> {
  const map = new Map<string, AggregatedAttendanceSummary>();
  if (studentIds.length === 0) return map;

  const grouped = await prisma.attendanceRecord.groupBy({
    by: ["studentId", "vehicleCategory"],
    where: {
      studentId: { in: studentIds },
      status: { in: ["PRESENT", "LATE"] },
      classNumber: { not: null },
    },
    _count: { _all: true },
    _max: { date: true },
  });

  for (const row of grouped) {
    const current = map.get(row.studentId) ?? {
      completed: 0,
      twoWheeler: 0,
      fourWheeler: 0,
      heavy: 0,
      lastDate: null,
    };
    const count = row._count._all;
    current.completed += count;
    if (row.vehicleCategory === "TWO_WHEELER") {
      current.twoWheeler += count;
    } else if (row.vehicleCategory === "LMV") {
      current.fourWheeler += count;
    } else if (row.vehicleCategory === "HEAVY") {
      current.heavy += count;
    }
    if (row._max.date && (!current.lastDate || row._max.date > current.lastDate)) {
      current.lastDate = row._max.date;
    }
    map.set(row.studentId, current);
  }

  return map;
}

function mapRecordToCardItem(r: {
  id: string;
  classNumber: number | null;
  date: Date;
  markedAt: Date;
  status: AttendanceStatus;
  vehicleCategory: VehicleCategory | null;
  acknowledgement: string | null;
  correctionNote: string | null;
  correctedAt: Date | null;
  correctedBy: { fullName: string } | null;
  instructor: { id: string; instructorCode: string; user: { fullName: string } };
  markedBy: { id: string; fullName: string; role: Role };
  booking: {
    id: string;
    bookingCode: string;
    sessionType: string;
    scheduledDate: Date;
    startTime: string;
    endTime: string;
    vehicle: { registrationNumber: string; makeModel: string } | null;
  } | null;
  correctionHistory: Array<{
    id: string;
    reason: string;
    previousStatus: AttendanceStatus;
    newStatus: AttendanceStatus;
    previousDate: Date;
    newDate: Date;
    previousClassNumber: number | null;
    newClassNumber: number | null;
    previousVehicleCategory: VehicleCategory | null;
    newVehicleCategory: VehicleCategory | null;
    previousInstructorId: string;
    newInstructorId: string;
    createdAt: Date;
    correctedBy: { fullName: string; role: Role };
  }>;
}): AttendanceCardRecord {
  const safeVehicleCat =
    r.vehicleCategory === "TWO_WHEELER" ||
    r.vehicleCategory === "LMV" ||
    r.vehicleCategory === "HEAVY"
      ? r.vehicleCategory
      : null;

  return {
    id: r.id,
    classNumber: r.classNumber,
    date: r.date.toISOString(),
    dateKey: getIstDateKey(r.date),
    markedAt: r.markedAt.toISOString(),
    status: r.status as AttendanceStatusValue,
    vehicleCategory: safeVehicleCat,
    acknowledgement: r.acknowledgement,
    correctionNote: r.correctionNote,
    correctedAt: r.correctedAt ? r.correctedAt.toISOString() : null,
    correctedByName: r.correctedBy?.fullName ?? null,
    instructor: {
      id: r.instructor.id,
      instructorCode: r.instructor.instructorCode,
      fullName: r.instructor.user.fullName,
    },
    markedBy: {
      id: r.markedBy.id,
      fullName: r.markedBy.fullName,
      role: r.markedBy.role,
    },
    booking: r.booking
      ? {
          id: r.booking.id,
          bookingCode: r.booking.bookingCode,
          sessionType: r.booking.sessionType,
          scheduledDate: r.booking.scheduledDate.toISOString(),
          startTime: r.booking.startTime,
          endTime: r.booking.endTime,
          vehicleRegistrationNumber: r.booking.vehicle?.registrationNumber ?? null,
          vehicleMakeModel: r.booking.vehicle?.makeModel ?? null,
        }
      : null,
    correctionHistory: r.correctionHistory.map((log) => ({
      id: log.id,
      reason: log.reason,
      previousStatus: log.previousStatus as AttendanceStatusValue,
      newStatus: log.newStatus as AttendanceStatusValue,
      previousDate: log.previousDate.toISOString(),
      newDate: log.newDate.toISOString(),
      previousClassNumber: log.previousClassNumber,
      newClassNumber: log.newClassNumber,
      previousVehicleCategory:
        log.previousVehicleCategory === "TWO_WHEELER" ||
        log.previousVehicleCategory === "LMV" ||
        log.previousVehicleCategory === "HEAVY"
          ? log.previousVehicleCategory
          : null,
      newVehicleCategory:
        log.newVehicleCategory === "TWO_WHEELER" ||
        log.newVehicleCategory === "LMV" ||
        log.newVehicleCategory === "HEAVY"
          ? log.newVehicleCategory
          : null,
      previousInstructorId: log.previousInstructorId,
      newInstructorId: log.newInstructorId,
      correctedByName: log.correctedBy.fullName,
      correctedByRole: log.correctedBy.role,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

export async function getStudentAttendanceCardPayload(
  studentId: string,
  viewer: {
    role: Role;
    userId: string;
    instructorId?: string | null;
    studentId?: string | null;
  }
): Promise<AttendanceCardPayload> {
  if (viewer.role === "STUDENT" && viewer.studentId !== studentId) {
    throw new AttendanceServiceError(
      "You can only view your own attendance card.",
      403,
      "FORBIDDEN"
    );
  }

  const { startUtc: todayStart, endUtc: todayEnd } = getIstDayBounds();

  const [student, activeInstructors] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        studentCode: true,
        status: true,
        approvedAt: true,
        address: true,
        twoWheelerTestDate: true,
        fourWheelerTestDate: true,
        drivingTestLocation: true,
        assignedInstructorId: true,
        additionalClasses: true,
        attendanceCompletedAt: true,
        user: {
          select: {
            fullName: true,
            phone: true,
            avatarUrl: true,
          },
        },
        course: {
          select: {
            id: true,
            code: true,
            name: true,
            vehicleCategory: true,
            durationDays: true,
            hPracticeSessions: true,
            roadPracticeSessions: true,
          },
        },
        assignedInstructor: {
          select: {
            id: true,
            instructorCode: true,
            user: { select: { fullName: true } },
          },
        },
        attendanceRecords: {
          orderBy: [{ classNumber: "asc" }, { date: "asc" }, { createdAt: "asc" }],
          include: {
            instructor: {
              select: {
                id: true,
                instructorCode: true,
                user: { select: { fullName: true } },
              },
            },
            markedBy: {
              select: { id: true, fullName: true, role: true },
            },
            correctedBy: {
              select: { fullName: true },
            },
            booking: {
              select: {
                id: true,
                bookingCode: true,
                sessionType: true,
                scheduledDate: true,
                startTime: true,
                endTime: true,
                vehicle: { select: { registrationNumber: true, makeModel: true } },
              },
            },
            correctionHistory: {
              orderBy: { createdAt: "desc" },
              include: {
                correctedBy: { select: { fullName: true, role: true } },
              },
            },
          },
        },
        bookings: {
          where: {
            scheduledDate: { gte: todayStart, lt: todayEnd },
            status: { in: ["CONFIRMED", "PENDING", "COMPLETED"] },
            sessionType: { not: "MOCK_TEST" },
            attendance: { is: null },
          },
          orderBy: { startTime: "asc" },
          select: {
            id: true,
            bookingCode: true,
            sessionType: true,
            scheduledDate: true,
            startTime: true,
            endTime: true,
            status: true,
            vehicle: { select: { registrationNumber: true } },
          },
        },
      },
    }),
    viewer.role === "ADMIN"
      ? prisma.instructorProfile.findMany({
          where: { isActive: true },
          orderBy: { instructorCode: "asc" },
          select: {
            id: true,
            instructorCode: true,
            user: { select: { fullName: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  if (!student) {
    throw new AttendanceServiceError("Student not found.", 404, "STUDENT_NOT_FOUND");
  }

  if (
    viewer.role === "INSTRUCTOR" &&
    (!viewer.instructorId || student.assignedInstructorId !== viewer.instructorId)
  ) {
    throw new AttendanceServiceError(
      "You can only access attendance cards for students assigned to you.",
      403,
      "FORBIDDEN"
    );
  }

  const mappedRecords = student.attendanceRecords.map(mapRecordToCardItem);
  const creditRecords = mappedRecords
    .filter((r) => isCreditAttendanceStatus(r.status) && r.classNumber !== null)
    .sort((a, b) => (a.classNumber ?? 0) - (b.classNumber ?? 0));
  const nonCreditRecords = mappedRecords.filter(
    (r) => !isCreditAttendanceStatus(r.status) || r.classNumber === null
  );

  const allocation = computeStudentAllocatedClasses(
    student.course,
    student.additionalClasses
  );
  const completedClasses = creditRecords.length;
  const remainingClasses = Math.max(0, allocation.totalAllocatedClasses - completedClasses);
  const completionPercentage =
    allocation.totalAllocatedClasses > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((completedClasses / allocation.totalAllocatedClasses) * 100))
        )
      : 0;
  const isCourseCompleted =
    allocation.totalAllocatedClasses > 0 && completedClasses >= allocation.totalAllocatedClasses;
  const nextClassNumber =
    allocation.totalAllocatedClasses > 0 && completedClasses < allocation.totalAllocatedClasses
      ? completedClasses + 1
      : null;

  const categoryBreakdown = {
    twoWheeler: creditRecords.filter((r) => r.vehicleCategory === "TWO_WHEELER").length,
    fourWheeler: creditRecords.filter((r) => r.vehicleCategory === "LMV").length,
    heavy: creditRecords.filter((r) => r.vehicleCategory === "HEAVY").length,
  };

  const profileCard = buildStudentProfileCardData({
    id: student.id,
    fullName: student.user.fullName,
    avatarUrl: student.user.avatarUrl,
    address: student.address,
    course: student.course,
    additionalClasses: student.additionalClasses,
    completedAttendanceCount: completedClasses,
    twoWheelerTestDate: student.twoWheelerTestDate,
    fourWheelerTestDate: student.fourWheelerTestDate,
  });

  const isEligibleStudentStatus = ["APPROVED", "ACTIVE", "COMPLETED"].includes(student.status);
  const canMark =
    (viewer.role === "ADMIN" || viewer.role === "INSTRUCTOR") &&
    isEligibleStudentStatus &&
    nextClassNumber !== null;

  return {
    student: {
      id: student.id,
      studentCode: student.studentCode,
      status: student.status,
      approvedAt: student.approvedAt ? student.approvedAt.toISOString() : null,
      fullName: student.user.fullName,
      avatarUrl: student.user.avatarUrl,
      phone: student.user.phone,
      address: student.address,
      twoWheelerTestDate: student.twoWheelerTestDate
        ? student.twoWheelerTestDate.toISOString()
        : null,
      fourWheelerTestDate: student.fourWheelerTestDate
        ? student.fourWheelerTestDate.toISOString()
        : null,
      drivingTestLocation: student.drivingTestLocation,
      course: student.course,
      assignedInstructor: student.assignedInstructor
        ? {
            id: student.assignedInstructor.id,
            instructorCode: student.assignedInstructor.instructorCode,
            fullName: student.assignedInstructor.user.fullName,
          }
        : null,
      profileCard,
    },
    summary: {
      baseAllocatedClasses: allocation.baseAllocatedClasses,
      additionalClasses: allocation.additionalClasses,
      totalAllocatedClasses: allocation.totalAllocatedClasses,
      completedClasses,
      remainingClasses,
      completionPercentage,
      isCourseCompleted,
      attendanceCompletedAt: student.attendanceCompletedAt
        ? student.attendanceCompletedAt.toISOString()
        : null,
      nextClassNumber,
      hasCombinedCourse: student.course?.vehicleCategory === "LMV_MCWG",
      categoryBreakdown,
    },
    records: creditRecords,
    nonCreditRecords,
    todayEligibleBookings: student.bookings.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      sessionType: b.sessionType,
      scheduledDate: b.scheduledDate.toISOString(),
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      vehicleRegistrationNumber: b.vehicle?.registrationNumber ?? null,
    })),
    instructors: activeInstructors.map((inst) => ({
      id: inst.id,
      instructorCode: inst.instructorCode,
      fullName: inst.user.fullName,
    })),
    permissions: {
      canMark,
      canCorrect: viewer.role === "ADMIN",
      canManageAllocation: viewer.role === "ADMIN",
    },
  };
}

export async function markStudentAttendanceTx(params: {
  actorUserId: string;
  actorRole: Role;
  actorInstructorId?: string | null;
  studentId: string;
  instructorId?: string;
  bookingId?: string;
  classNumber?: number;
  vehicleCategory?: AttendanceVehicleCategoryValue;
  date: string;
  status: AttendanceStatus;
  acknowledgement?: string;
}) {
  if (params.actorRole !== "ADMIN" && params.actorRole !== "INSTRUCTOR") {
    throw new AttendanceServiceError(
      "Only instructors and administrators can mark attendance.",
      403,
      "FORBIDDEN"
    );
  }

  const parsedDate = parseIstDate(params.date);
  if (!parsedDate) {
    throw new AttendanceServiceError("Invalid attendance date.", 400, "INVALID_DATE");
  }
  const dateKey = getIstDateKey(parsedDate);
  const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(dateKey);

  const createdRecord = await runSerializableAttendanceTx(async (tx) => {
    await acquireAttendanceStudentLock(tx, params.studentId);

    const student = await tx.studentProfile.findUnique({
      where: { id: params.studentId },
      select: {
        id: true,
        userId: true,
        studentCode: true,
        status: true,
        assignedInstructorId: true,
        additionalClasses: true,
        attendanceCompletedAt: true,
        course: {
          select: {
            vehicleCategory: true,
            hPracticeSessions: true,
            roadPracticeSessions: true,
          },
        },
      },
    });

    if (!student) {
      throw new AttendanceServiceError("Student profile not found.", 404, "STUDENT_NOT_FOUND");
    }

    if (!["APPROVED", "ACTIVE", "COMPLETED"].includes(student.status)) {
      throw new AttendanceServiceError(
        "Attendance cannot be marked before the student registration is approved.",
        400,
        "STUDENT_NOT_APPROVED"
      );
    }

    let resolvedInstructorId = params.instructorId ?? student.assignedInstructorId ?? "";
    if (params.actorRole === "INSTRUCTOR") {
      if (!params.actorInstructorId) {
        throw new AttendanceServiceError("Instructor profile missing.", 403, "FORBIDDEN");
      }
      if (student.assignedInstructorId !== params.actorInstructorId) {
        throw new AttendanceServiceError(
          "Instructors can only mark attendance for their own assigned students.",
          403,
          "FORBIDDEN"
        );
      }
      resolvedInstructorId = params.actorInstructorId;
    } else {
      if (!resolvedInstructorId) {
        throw new AttendanceServiceError(
          "An instructor must be assigned before marking attendance.",
          400,
          "INSTRUCTOR_REQUIRED"
        );
      }
      const instExists = await tx.instructorProfile.findUnique({
        where: { id: resolvedInstructorId },
        select: { id: true },
      });
      if (!instExists) {
        throw new AttendanceServiceError(
          "Selected instructor was not found.",
          404,
          "INSTRUCTOR_NOT_FOUND"
        );
      }
    }

    let resolvedBookingId: string | null = params.bookingId ?? null;
    if (resolvedBookingId) {
      const booking = await tx.booking.findUnique({
        where: { id: resolvedBookingId },
        select: {
          id: true,
          studentId: true,
          instructorId: true,
          status: true,
          sessionType: true,
        },
      });
      if (!booking) {
        throw new AttendanceServiceError("Booking not found.", 404, "BOOKING_NOT_FOUND");
      }
      if (booking.studentId !== params.studentId) {
        throw new AttendanceServiceError(
          "Booking does not belong to the specified student.",
          400,
          "BOOKING_MISMATCH"
        );
      }
      if (params.actorRole === "INSTRUCTOR" && booking.instructorId !== resolvedInstructorId) {
        throw new AttendanceServiceError(
          "Instructors can only mark attendance for their own assigned sessions.",
          403,
          "FORBIDDEN"
        );
      }
      if (booking.status === "CANCELLED") {
        throw new AttendanceServiceError(
          "Cannot mark attendance for a cancelled booking.",
          400,
          "BOOKING_CANCELLED"
        );
      }

      const existingBookingAttendance = await tx.attendanceRecord.findUnique({
        where: { bookingId: resolvedBookingId },
        select: { id: true, classNumber: true, status: true },
      });
      if (existingBookingAttendance) {
        throw new AttendanceServiceError(
          "Attendance has already been recorded for this session.",
          409,
          "DUPLICATE_BOOKING_ATTENDANCE"
        );
      }
    } else {
      // Check if there is an unlinked completed/active training booking on the same IST day
      // so completing a session and marking attendance never double-count the same class.
      const sameDayBookings = await tx.booking.findMany({
        where: {
          studentId: params.studentId,
          scheduledDate: { gte: dayStart, lt: dayEnd },
          status: { in: ["COMPLETED", "CONFIRMED"] },
          sessionType: { not: "MOCK_TEST" },
          attendance: { is: null },
        },
        select: { id: true, status: true },
        orderBy: [{ status: "desc" }, { startTime: "asc" }],
      });
      if (sameDayBookings.length === 1) {
        resolvedBookingId = sameDayBookings[0].id;
      } else {
        const completedToday = sameDayBookings.filter((b) => b.status === "COMPLETED");
        if (completedToday.length === 1) {
          resolvedBookingId = completedToday[0].id;
        }
      }
    }

    const resolvedVehicleCategory = resolveAttendanceVehicleCategory(
      student.course?.vehicleCategory ?? null,
      params.vehicleCategory
    );

    const isCredit = isCreditAttendanceStatus(params.status);
    let assignedClassNumber: number | null = null;
    let nextCompletedCount = 0;

    const allocation = computeStudentAllocatedClasses(
      student.course,
      student.additionalClasses
    );

    if (isCredit) {
      if (allocation.totalAllocatedClasses <= 0) {
        throw new AttendanceServiceError(
          "No training classes are allocated to this student yet. Assign a course or add classes first.",
          400,
          "NO_CLASSES_ALLOCATED"
        );
      }

      const existingCreditCount = await tx.attendanceRecord.count({
        where: {
          studentId: params.studentId,
          status: { in: ["PRESENT", "LATE"] },
          classNumber: { not: null },
        },
      });

      if (existingCreditCount >= allocation.totalAllocatedClasses) {
        throw new AttendanceServiceError(
          `All ${allocation.totalAllocatedClasses} allocated classes have already been completed.`,
          409,
          "ALLOCATION_EXHAUSTED"
        );
      }

      const expectedNextClassNumber = existingCreditCount + 1;
      if (params.classNumber !== undefined) {
        if (params.classNumber <= existingCreditCount) {
          throw new AttendanceServiceError(
            `Class #${params.classNumber} has already been completed.`,
            409,
            "DUPLICATE_CLASS_NUMBER"
          );
        }
        if (params.classNumber !== expectedNextClassNumber) {
          throw new AttendanceServiceError(
            `Classes must be marked sequentially. Next eligible class is #${expectedNextClassNumber}.`,
            400,
            "OUT_OF_ORDER_CLASS"
          );
        }
      }

      assignedClassNumber = expectedNextClassNumber;
      nextCompletedCount = existingCreditCount + 1;
    } else {
      const duplicateAbsent = await tx.attendanceRecord.findFirst({
        where: {
          studentId: params.studentId,
          date: { gte: dayStart, lt: dayEnd },
          status: "ABSENT",
          bookingId: resolvedBookingId,
        },
        select: { id: true },
      });
      if (duplicateAbsent) {
        throw new AttendanceServiceError(
          "An absent entry is already recorded for this student on this date.",
          409,
          "DUPLICATE_ABSENT"
        );
      }
    }

    const now = new Date();
    const created = await tx.attendanceRecord.create({
      data: {
        bookingId: resolvedBookingId,
        studentId: params.studentId,
        instructorId: resolvedInstructorId,
        date: parsedDate,
        classNumber: assignedClassNumber,
        vehicleCategory: resolvedVehicleCategory as VehicleCategory | null,
        status: params.status,
        acknowledgement: params.acknowledgement?.trim() || null,
        markedById: params.actorUserId,
        markedAt: now,
      },
    });

    if (
      isCredit &&
      nextCompletedCount >= allocation.totalAllocatedClasses &&
      !student.attendanceCompletedAt
    ) {
      await tx.studentProfile.update({
        where: { id: student.id },
        data: { attendanceCompletedAt: now },
      });
    }

    return { created, studentUserId: student.userId, allocation };
  });

  await recordAuditLog({
    actorId: params.actorUserId,
    actorRole: params.actorRole,
    action: "ATTENDANCE_MARKED",
    entityType: "AttendanceRecord",
    entityId: createdRecord.created.id,
    details: {
      studentId: params.studentId,
      classNumber: createdRecord.created.classNumber,
      vehicleCategory: createdRecord.created.vehicleCategory,
      status: createdRecord.created.status,
      date: dateKey,
      bookingId: createdRecord.created.bookingId,
    },
  });

  if (createdRecord.created.classNumber !== null) {
    const isCompleted =
      createdRecord.created.classNumber >= createdRecord.allocation.totalAllocatedClasses;
    await dispatchNotification({
      userId: createdRecord.studentUserId,
      title: isCompleted
        ? "Course Attendance Completed!"
        : `Class #${createdRecord.created.classNumber} Attendance Recorded`,
      message: isCompleted
        ? `Congratulations! All ${createdRecord.allocation.totalAllocatedClasses} allocated driving classes are now marked complete on your digital attendance card.`
        : `Class #${createdRecord.created.classNumber} has been marked ${createdRecord.created.status} on your Veena attendance card.`,
      type: "SYSTEM",
      linkUrl: "/student/attendance",
    }).catch(() => {});
  }

  return createdRecord.created;
}

export async function correctStudentAttendanceTx(params: {
  actorUserId: string;
  actorRole: Role;
  id: string;
  status: AttendanceStatus;
  correctionNote: string;
  date?: string;
  vehicleCategory?: AttendanceVehicleCategoryValue | null;
  instructorId?: string;
  acknowledgement?: string | null;
}) {
  if (params.actorRole !== "ADMIN") {
    throw new AttendanceServiceError(
      "Only administrators can correct confirmed attendance records.",
      403,
      "FORBIDDEN"
    );
  }

  const trimmedNote = params.correctionNote.trim();
  if (trimmedNote.length < 5) {
    throw new AttendanceServiceError(
      "Correction reason must be at least 5 characters.",
      400,
      "CORRECTION_REASON_REQUIRED"
    );
  }

  const result = await runSerializableAttendanceTx(async (tx) => {
    const existing = await tx.attendanceRecord.findUnique({
      where: { id: params.id },
      include: {
        student: {
          select: {
            id: true,
            additionalClasses: true,
            attendanceCompletedAt: true,
            course: {
              select: {
                vehicleCategory: true,
                hPracticeSessions: true,
                roadPracticeSessions: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AttendanceServiceError("Attendance record not found.", 404, "RECORD_NOT_FOUND");
    }

    await acquireAttendanceStudentLock(tx, existing.studentId);

    const parsedDate = params.date ? parseIstDate(params.date) : existing.date;
    if (!parsedDate) {
      throw new AttendanceServiceError("Invalid corrected date.", 400, "INVALID_DATE");
    }

    let nextInstructorId = existing.instructorId;
    if (params.instructorId && params.instructorId !== existing.instructorId) {
      const instExists = await tx.instructorProfile.findUnique({
        where: { id: params.instructorId },
        select: { id: true },
      });
      if (!instExists) {
        throw new AttendanceServiceError("Selected instructor not found.", 404, "INSTRUCTOR_NOT_FOUND");
      }
      nextInstructorId = params.instructorId;
    }

    const nextVehicleCategory =
      params.vehicleCategory !== undefined
        ? params.vehicleCategory === null
          ? null
          : resolveAttendanceVehicleCategory(
              existing.student.course?.vehicleCategory ?? null,
              params.vehicleCategory
            )
        : existing.vehicleCategory;

    const wasCredit =
      isCreditAttendanceStatus(existing.status) && existing.classNumber !== null;
    const willBeCredit = isCreditAttendanceStatus(params.status);
    const allocation = computeStudentAllocatedClasses(
      existing.student.course,
      existing.student.additionalClasses
    );

    let nextClassNumber = existing.classNumber;

    if (wasCredit && !willBeCredit) {
      const removedClassNumber = existing.classNumber!;
      nextClassNumber = null;

      // Clear this record's classNumber first so subsequent sequential compaction cannot collide
      await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: { classNumber: null },
      });

      const laterRecords = await tx.attendanceRecord.findMany({
        where: {
          studentId: existing.studentId,
          status: { in: ["PRESENT", "LATE"] },
          classNumber: { gt: removedClassNumber },
        },
        orderBy: { classNumber: "asc" },
        select: { id: true, classNumber: true },
      });

      for (const lr of laterRecords) {
        await tx.attendanceRecord.update({
          where: { id: lr.id },
          data: { classNumber: lr.classNumber! - 1 },
        });
      }
    } else if (!wasCredit && willBeCredit) {
      const currentCreditCount = await tx.attendanceRecord.count({
        where: {
          studentId: existing.studentId,
          status: { in: ["PRESENT", "LATE"] },
          classNumber: { not: null },
        },
      });
      if (
        allocation.totalAllocatedClasses > 0 &&
        currentCreditCount >= allocation.totalAllocatedClasses
      ) {
        throw new AttendanceServiceError(
          `Cannot restore this entry as ${params.status}: all ${allocation.totalAllocatedClasses} allocated classes are already filled.`,
          409,
          "ALLOCATION_EXHAUSTED"
        );
      }
      nextClassNumber = currentCreditCount + 1;
    }

    const now = new Date();
    const updated = await tx.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        status: params.status,
        date: parsedDate,
        classNumber: nextClassNumber,
        vehicleCategory: nextVehicleCategory as VehicleCategory | null,
        instructorId: nextInstructorId,
        ...(params.acknowledgement !== undefined
          ? { acknowledgement: params.acknowledgement?.trim() || null }
          : {}),
        correctionNote: trimmedNote,
        correctedById: params.actorUserId,
        correctedAt: now,
      },
    });

    await tx.attendanceCorrectionLog.create({
      data: {
        attendanceRecordId: existing.id,
        correctedById: params.actorUserId,
        reason: trimmedNote,
        previousStatus: existing.status,
        newStatus: params.status,
        previousDate: existing.date,
        newDate: parsedDate,
        previousClassNumber: existing.classNumber,
        newClassNumber: nextClassNumber,
        previousVehicleCategory: existing.vehicleCategory,
        newVehicleCategory: nextVehicleCategory as VehicleCategory | null,
        previousInstructorId: existing.instructorId,
        newInstructorId: nextInstructorId,
      },
    });

    const finalCompletedCount = await tx.attendanceRecord.count({
      where: {
        studentId: existing.studentId,
        status: { in: ["PRESENT", "LATE"] },
        classNumber: { not: null },
      },
    });

    const shouldBeCompletedAt =
      allocation.totalAllocatedClasses > 0 &&
      finalCompletedCount >= allocation.totalAllocatedClasses;

    if (shouldBeCompletedAt && !existing.student.attendanceCompletedAt) {
      await tx.studentProfile.update({
        where: { id: existing.studentId },
        data: { attendanceCompletedAt: now },
      });
    } else if (!shouldBeCompletedAt && existing.student.attendanceCompletedAt) {
      await tx.studentProfile.update({
        where: { id: existing.studentId },
        data: { attendanceCompletedAt: null },
      });
    }

    return { existing, updated };
  });

  await recordAuditLog({
    actorId: params.actorUserId,
    actorRole: params.actorRole,
    action: "ATTENDANCE_CORRECTED",
    entityType: "AttendanceRecord",
    entityId: result.updated.id,
    details: {
      studentId: result.existing.studentId,
      reason: trimmedNote,
      previousStatus: result.existing.status,
      newStatus: result.updated.status,
      previousClassNumber: result.existing.classNumber,
      newClassNumber: result.updated.classNumber,
      previousVehicleCategory: result.existing.vehicleCategory,
      newVehicleCategory: result.updated.vehicleCategory,
      previousDate: getIstDateKey(result.existing.date),
      newDate: getIstDateKey(result.updated.date),
    },
  });

  return result.updated;
}

export async function updateStudentAdditionalClassesTx(params: {
  actorUserId: string;
  actorRole: Role;
  studentId: string;
  additionalClasses: number;
  reason: string;
}) {
  if (params.actorRole !== "ADMIN") {
    throw new AttendanceServiceError(
      "Only administrators can manage additional class allocations.",
      403,
      "FORBIDDEN"
    );
  }

  const trimmedReason = params.reason.trim();
  if (trimmedReason.length < 3) {
    throw new AttendanceServiceError(
      "Please enter a reason (at least 3 characters) for changing class allocation.",
      400,
      "REASON_REQUIRED"
    );
  }

  if (
    !Number.isInteger(params.additionalClasses) ||
    params.additionalClasses < 0 ||
    params.additionalClasses > 60
  ) {
    throw new AttendanceServiceError(
      "Additional classes must be a whole number between 0 and 60.",
      400,
      "INVALID_ALLOCATION"
    );
  }

  const result = await runSerializableAttendanceTx(async (tx) => {
    await acquireAttendanceStudentLock(tx, params.studentId);

    const student = await tx.studentProfile.findUnique({
      where: { id: params.studentId },
      select: {
        id: true,
        userId: true,
        additionalClasses: true,
        attendanceCompletedAt: true,
        course: {
          select: {
            hPracticeSessions: true,
            roadPracticeSessions: true,
          },
        },
      },
    });
    if (!student) {
      throw new AttendanceServiceError("Student not found.", 404, "STUDENT_NOT_FOUND");
    }

    const completedCount = await tx.attendanceRecord.count({
      where: {
        studentId: params.studentId,
        status: { in: ["PRESENT", "LATE"] },
        classNumber: { not: null },
      },
    });

    const nextAllocation = computeStudentAllocatedClasses(
      student.course,
      params.additionalClasses
    );

    if (nextAllocation.totalAllocatedClasses < completedCount) {
      throw new AttendanceServiceError(
        `Cannot reduce total classes (${nextAllocation.totalAllocatedClasses}) below already completed classes (${completedCount}).`,
        400,
        "BELOW_COMPLETED"
      );
    }

    const nextCompletedAt =
      nextAllocation.totalAllocatedClasses > 0 &&
      completedCount >= nextAllocation.totalAllocatedClasses
        ? student.attendanceCompletedAt ?? new Date()
        : null;

    const updated = await tx.studentProfile.update({
      where: { id: params.studentId },
      data: {
        additionalClasses: params.additionalClasses,
        attendanceCompletedAt: nextCompletedAt,
      },
      select: {
        id: true,
        additionalClasses: true,
        attendanceCompletedAt: true,
      },
    });

    return {
      previousAdditional: student.additionalClasses,
      updated,
      studentUserId: student.userId,
      totalAllocated: nextAllocation.totalAllocatedClasses,
    };
  });

  await recordAuditLog({
    actorId: params.actorUserId,
    actorRole: params.actorRole,
    action: "ATTENDANCE_ALLOCATION_UPDATED",
    entityType: "StudentProfile",
    entityId: params.studentId,
    details: {
      previousAdditionalClasses: result.previousAdditional,
      newAdditionalClasses: result.updated.additionalClasses,
      totalAllocatedClasses: result.totalAllocated,
      reason: trimmedReason,
    },
  });

  await dispatchNotification({
    userId: result.studentUserId,
    title: "Class Allocation Updated",
    message: `Your attendance card allocation has been updated to ${result.totalAllocated} total classes (${result.updated.additionalClasses} additional).`,
    type: "SYSTEM",
    linkUrl: "/student/attendance",
  }).catch(() => {});

  return result.updated;
}

/**
 * Called inside booking/schedule completion flows so completing a registered student's
 * training booking records sequential attendance atomically without double-counting.
 */
export async function syncCompletedBookingAttendanceTx(
  tx: Prisma.TransactionClient,
  params: { bookingId: string; actorUserId: string }
): Promise<{ action: "SKIPPED" | "LINKED" | "CREATED"; attendanceId?: string }> {
  const booking = await tx.booking.findUnique({
    where: { id: params.bookingId },
    select: {
      id: true,
      studentId: true,
      instructorId: true,
      sessionType: true,
      scheduledDate: true,
      status: true,
      dailyStatus: true,
      vehicle: { select: { vehicleCategory: true } },
    },
  });

  if (
    !booking ||
    !booking.studentId ||
    booking.sessionType === "MOCK_TEST" ||
    booking.status !== "COMPLETED" ||
    booking.dailyStatus === "POSTPONED"
  ) {
    return { action: "SKIPPED" };
  }

  await acquireAttendanceStudentLock(tx, booking.studentId);

  const existingByBooking = await tx.attendanceRecord.findUnique({
    where: { bookingId: booking.id },
    select: { id: true },
  });
  if (existingByBooking) {
    return { action: "SKIPPED", attendanceId: existingByBooking.id };
  }

  const dateKey = getIstDateKey(booking.scheduledDate);
  const { startUtc: dayStart, endUtc: dayEnd } = getIstDayBounds(dateKey);

  // If the instructor already marked a general attendance box for this student on the same IST date,
  // link this booking to that existing record instead of counting the same class twice.
  const sameDayUnlinked = await tx.attendanceRecord.findFirst({
    where: {
      studentId: booking.studentId,
      bookingId: null,
      status: { in: ["PRESENT", "LATE"] },
      date: { gte: dayStart, lt: dayEnd },
    },
    orderBy: [{ classNumber: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });

  if (sameDayUnlinked) {
    await tx.attendanceRecord.update({
      where: { id: sameDayUnlinked.id },
      data: { bookingId: booking.id },
    });
    return { action: "LINKED", attendanceId: sameDayUnlinked.id };
  }

  const student = await tx.studentProfile.findUnique({
    where: { id: booking.studentId },
    select: {
      id: true,
      additionalClasses: true,
      attendanceCompletedAt: true,
      course: {
        select: {
          vehicleCategory: true,
          hPracticeSessions: true,
          roadPracticeSessions: true,
        },
      },
    },
  });

  if (!student) {
    return { action: "SKIPPED" };
  }

  const allocation = computeStudentAllocatedClasses(
    student.course,
    student.additionalClasses
  );
  if (allocation.totalAllocatedClasses <= 0) {
    return { action: "SKIPPED" };
  }

  const completedCount = await tx.attendanceRecord.count({
    where: {
      studentId: booking.studentId,
      status: { in: ["PRESENT", "LATE"] },
      classNumber: { not: null },
    },
  });

  if (completedCount >= allocation.totalAllocatedClasses) {
    return { action: "SKIPPED" };
  }

  let inferredVehicleCat: VehicleCategory | null = null;
  if (
    booking.vehicle?.vehicleCategory === "TWO_WHEELER" ||
    booking.vehicle?.vehicleCategory === "LMV" ||
    booking.vehicle?.vehicleCategory === "HEAVY"
  ) {
    inferredVehicleCat = booking.vehicle.vehicleCategory;
  } else if (student.course?.vehicleCategory === "TWO_WHEELER") {
    inferredVehicleCat = "TWO_WHEELER";
  } else if (student.course?.vehicleCategory === "HEAVY") {
    inferredVehicleCat = "HEAVY";
  } else if (
    student.course?.vehicleCategory === "LMV" ||
    student.course?.vehicleCategory === "LMV_MCWG"
  ) {
    inferredVehicleCat = "LMV";
  }

  const parsedDate = parseIstDate(dateKey) ?? booking.scheduledDate;
  const now = new Date();
  const nextClassNumber = completedCount + 1;

  const created = await tx.attendanceRecord.create({
    data: {
      bookingId: booking.id,
      studentId: booking.studentId,
      instructorId: booking.instructorId,
      date: parsedDate,
      classNumber: nextClassNumber,
      vehicleCategory: inferredVehicleCat,
      status: "PRESENT",
      markedById: params.actorUserId,
      markedAt: now,
    },
    select: { id: true },
  });

  if (
    nextClassNumber >= allocation.totalAllocatedClasses &&
    !student.attendanceCompletedAt
  ) {
    await tx.studentProfile.update({
      where: { id: student.id },
      data: { attendanceCompletedAt: now },
    });
  }

  return { action: "CREATED", attendanceId: created.id };
}
