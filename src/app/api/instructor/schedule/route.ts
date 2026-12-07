import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { getAggregatedAttendanceCounts } from "@/lib/attendance-service";
import {
  buildStudentProfileCardData,
  deriveVehicleCategories,
  isCompletedTrainingClass,
  type StudentProfileCardBookingInput,
  type StudentVehiclePillCategory,
} from "@/lib/portal/student-profile-card";
import {
  ACTIVITY_TYPE_META,
  mapBookingToActivityType,
  mapBookingToDutyTaskStatus,
  resolveBookingHQueueStatus,
  type HGroundQueueStatusValue,
  type HQueueEntryItem,
  type InstructorActivityTypeValue,
  type ScheduleStudentSummary,
  type TodayDutyItem,
  type UpcomingTestItem,
} from "@/lib/portal/instructor-schedule";
import { diffIstCalendarDays, getIstDateKey, getIstDayBounds } from "@/lib/timezone";

function derivePreparationStatus(
  progressRecords: Array<{ score: number; status: string }>,
  bookings: StudentProfileCardBookingInput[],
  totalAllocated: number
): string | null {
  if (progressRecords.length > 0) {
    const avgScore = Math.round(
      progressRecords.reduce((sum, p) => sum + p.score, 0) / progressRecords.length
    );
    const completedSkills = progressRecords.filter((p) => p.status === "COMPLETED").length;
    if (avgScore >= 80 || completedSkills === progressRecords.length) {
      return `Test Ready (${avgScore}% avg)`;
    }
    if (avgScore >= 50) {
      return `In Preparation (${avgScore}% avg)`;
    }
    return `Needs Practice (${avgScore}% avg)`;
  }

  const completedClasses = bookings.filter(isCompletedTrainingClass).length;
  if (completedClasses > 0 && totalAllocated > 0) {
    const pct = Math.min(100, Math.round((completedClasses / totalAllocated) * 100));
    if (pct >= 80) return `Test Ready (${completedClasses}/${totalAllocated} classes)`;
    return `In Preparation (${completedClasses}/${totalAllocated} classes)`;
  }

  return null;
}

const ACTIVE_QUEUE_STATUSES: ReadonlySet<HGroundQueueStatusValue> = new Set([
  "ARRIVED",
  "WAITING",
  "PRACTISING",
  "COMPLETED",
]);

function hQueueRank(status: HGroundQueueStatusValue): number {
  switch (status) {
    case "PRACTISING":
      return 5;
    case "WAITING":
      return 4;
    case "ARRIVED":
      return 3;
    case "COMPLETED":
      return 2;
    case "EXPECTED":
      return 1;
    case "ABSENT":
    default:
      return 0;
  }
}

export async function GET() {
  try {
    const session = await requireRole(["INSTRUCTOR"]);
    const instructorId = session.instructorProfile?.id;
    if (!instructorId) {
      return NextResponse.json({ error: "Instructor profile not found." }, { status: 404 });
    }

    const { dateKey: todayDateKey, startUtc: todayStart, endUtc: todayEnd } = getIstDayBounds();

    const [todayDuties, todayBookings, officialTestStudents, upcomingTestDuties] =
      await Promise.all([
        prisma.practiceSession.findMany({
          where: {
            instructorId,
            isOperationalDuty: true,
            scheduledDate: { gte: todayStart, lt: todayEnd },
          },
          include: {
            vehicle: {
              select: { id: true, registrationNumber: true, makeModel: true },
            },
            dutyStudents: {
              orderBy: [{ queueNumber: "asc" }, { createdAt: "asc" }],
              include: {
                student: {
                  select: {
                    id: true,
                    studentCode: true,
                    address: true,
                    assignedInstructorId: true,
                    additionalClasses: true,
                    twoWheelerTestDate: true,
                    fourWheelerTestDate: true,
                    user: { select: { fullName: true, phone: true, avatarUrl: true } },
                    course: {
                      select: {
                        vehicleCategory: true,
                        hPracticeSessions: true,
                        roadPracticeSessions: true,
                      },
                    },
                    bookings: {
                      select: {
                        sessionType: true,
                        scheduledDate: true,
                        status: true,
                        dailyStatus: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: [{ startTime: "asc" }, { endTime: "asc" }],
        }),
        prisma.booking.findMany({
          where: {
            instructorId,
            scheduledDate: { gte: todayStart, lt: todayEnd },
          },
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                address: true,
                assignedInstructorId: true,
                additionalClasses: true,
                twoWheelerTestDate: true,
                fourWheelerTestDate: true,
                user: { select: { fullName: true, phone: true, avatarUrl: true } },
                course: {
                  select: {
                    vehicleCategory: true,
                    hPracticeSessions: true,
                    roadPracticeSessions: true,
                  },
                },
                bookings: {
                  select: {
                    sessionType: true,
                    scheduledDate: true,
                    status: true,
                    dailyStatus: true,
                  },
                },
              },
            },
            vehicle: {
              select: { id: true, registrationNumber: true, makeModel: true },
            },
          },
          orderBy: [{ startTime: "asc" }, { endTime: "asc" }],
        }),
        prisma.studentProfile.findMany({
          where: {
            assignedInstructorId: instructorId,
            OR: [
              { twoWheelerTestDate: { gte: todayStart } },
              { fourWheelerTestDate: { gte: todayStart } },
            ],
          },
          select: {
            id: true,
            studentCode: true,
            status: true,
            approvedAt: true,
            address: true,
            additionalClasses: true,
            twoWheelerTestDate: true,
            fourWheelerTestDate: true,
            drivingTestLocation: true,
            user: { select: { fullName: true, phone: true, avatarUrl: true } },
            course: {
              select: {
                name: true,
                vehicleCategory: true,
                hPracticeSessions: true,
                roadPracticeSessions: true,
              },
            },
            progressRecords: {
              select: { score: true, status: true },
            },
            bookings: {
              select: {
                sessionType: true,
                scheduledDate: true,
                status: true,
                dailyStatus: true,
              },
            },
          },
        }),
        prisma.practiceSession.findMany({
          where: {
            instructorId,
            isOperationalDuty: true,
            activityType: { in: ["DRIVING_TEST_ASSISTANCE", "H_TEST_ASSISTANCE"] },
            scheduledDate: { gte: todayStart },
            taskStatus: { in: ["SCHEDULED", "IN_PROGRESS"] },
          },
          include: {
            dutyStudents: {
              where: {
                student: { assignedInstructorId: instructorId },
              },
              include: {
                student: {
                  select: {
                    id: true,
                    studentCode: true,
                    status: true,
                    approvedAt: true,
                    address: true,
                    additionalClasses: true,
                    twoWheelerTestDate: true,
                    fourWheelerTestDate: true,
                    drivingTestLocation: true,
                    user: { select: { fullName: true, phone: true, avatarUrl: true } },
                    course: {
                      select: {
                        name: true,
                        vehicleCategory: true,
                        hPracticeSessions: true,
                        roadPracticeSessions: true,
                      },
                    },
                    progressRecords: {
                      select: { score: true, status: true },
                    },
                    bookings: {
                      select: {
                        sessionType: true,
                        scheduledDate: true,
                        status: true,
                        dailyStatus: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }],
        }),
      ]);

    const scheduleStudentIds = Array.from(
      new Set<string>([
        ...todayDuties.flatMap((d) => d.dutyStudents.map((ds) => ds.student.id)),
        ...todayBookings.flatMap((b) => (b.student ? [b.student.id] : [])),
        ...officialTestStudents.map((s) => s.id),
        ...upcomingTestDuties.flatMap((d) => d.dutyStudents.map((ds) => ds.student.id)),
      ])
    );
    const attendanceCountsMap = await getAggregatedAttendanceCounts(scheduleStudentIds);

    // 1. Build Today Tab chronological duties + bookings
    const dutyTodayItems: TodayDutyItem[] = todayDuties.map((d) => {
      const activityType = (d.activityType ?? "OTHER_DUTY") as InstructorActivityTypeValue;
      const students: ScheduleStudentSummary[] = d.dutyStudents.map((ds) => ({
        id: ds.student.id,
        studentCode: ds.student.studentCode,
        fullName: ds.student.user.fullName,
        phone: ds.student.user.phone,
        avatarUrl: ds.student.user.avatarUrl,
        canOpenProfile: ds.student.assignedInstructorId === instructorId,
      }));
      return {
        id: d.id,
        source: "DUTY",
        code: d.sessionCode,
        activityType,
        activityName: d.title?.trim() || ACTIVITY_TYPE_META[activityType].label,
        scheduledDate: d.scheduledDate.toISOString(),
        startTime: d.startTime,
        endTime: d.endTime,
        status: d.taskStatus,
        location: d.location ?? null,
        notes: d.notes ?? null,
        completedAt: d.completedAt ? d.completedAt.toISOString() : null,
        vehicle: d.vehicle ?? null,
        students,
        guestName: null,
        studentCount: students.length,
      };
    });

    const bookingTodayItems: TodayDutyItem[] = todayBookings.map((b) => {
      const activityType = mapBookingToActivityType(
        b.sessionType,
        b.student?.course?.vehicleCategory
      );
      const students: ScheduleStudentSummary[] = b.student
        ? [
            {
              id: b.student.id,
              studentCode: b.student.studentCode,
              fullName: b.student.user.fullName,
              phone: b.student.user.phone,
              avatarUrl: b.student.user.avatarUrl,
              canOpenProfile: b.student.assignedInstructorId === instructorId,
            },
          ]
        : [];
      return {
        id: b.id,
        source: "BOOKING",
        code: b.bookingCode,
        activityType,
        activityName: ACTIVITY_TYPE_META[activityType].label,
        scheduledDate: b.scheduledDate.toISOString(),
        startTime: b.startTime,
        endTime: b.endTime,
        status: mapBookingToDutyTaskStatus(b.status, b.dailyStatus),
        location: b.location ?? null,
        notes: b.dailyStatusNote ?? b.notes ?? null,
        completedAt: b.completedAt
          ? b.completedAt.toISOString()
          : b.status === "COMPLETED" || b.dailyStatus === "COMPLETED"
            ? (b.dailyStatusUpdatedAt ?? b.updatedAt).toISOString()
            : null,
        vehicle: b.vehicle ?? null,
        students,
        guestName: b.student ? null : b.guestName ?? "Guest Visitor",
        studentCount: b.student ? 1 : b.isGuest ? 1 : 0,
      };
    });

    const todayItems = [...dutyTodayItems, ...bookingTodayItems].sort((a, b) => {
      const startCmp = a.startTime.localeCompare(b.startTime);
      if (startCmp !== 0) return startCmp;
      return a.endTime.localeCompare(b.endTime);
    });

    // 2. Build Upcoming Test Tab strictly from confirmed Official Driving Test dates
    // (and official test assistance duties, never MOCK_TEST bookings).
    // Deduplicate strictly by (studentId, dateKey) so no student has duplicate entries.
    const testEntryMap = new Map<string, UpcomingTestItem>();

    // Index any matching official test assistance duties by (studentId, dateKey)
    const testDutyContextMap = new Map<
      string,
      { startTime: string; endTime: string; location: string | null; label: string }
    >();
    for (const d of upcomingTestDuties) {
      const dateKey = getIstDateKey(d.scheduledDate);
      const actType = (d.activityType ?? "DRIVING_TEST_ASSISTANCE") as InstructorActivityTypeValue;
      const label = d.title?.trim() || ACTIVITY_TYPE_META[actType].label;
      for (const ds of d.dutyStudents) {
        const key = `${ds.student.id}:${dateKey}`;
        if (!testDutyContextMap.has(key)) {
          testDutyContextMap.set(key, {
            startTime: d.startTime,
            endTime: d.endTime,
            location: d.location ?? null,
            label,
          });
        }
      }
    }

    for (const stu of officialTestStudents) {
      const totalAllocated =
        (stu.course?.hPracticeSessions ?? 0) +
        (stu.course?.roadPracticeSessions ?? 0) +
        Math.max(0, stu.additionalClasses ?? 0);
      const completedAtt = attendanceCountsMap.get(stu.id)?.completed ?? 0;
      const prepStatus = derivePreparationStatus(
        stu.progressRecords,
        stu.bookings,
        totalAllocated
      );
      const profileCard = buildStudentProfileCardData({
        id: stu.id,
        fullName: stu.user.fullName,
        avatarUrl: stu.user.avatarUrl,
        address: stu.address,
        course: stu.course,
        additionalClasses: stu.additionalClasses,
        completedAttendanceCount: completedAtt,
        twoWheelerTestDate: stu.twoWheelerTestDate,
        fourWheelerTestDate: stu.fourWheelerTestDate,
      });

      const byDate = new Map<
        string,
        { testDate: Date; categories: StudentVehiclePillCategory[] }
      >();

      const addOfficialDate = (
        rawDate: Date | null,
        category: "TWO_WHEELER" | "FOUR_WHEELER"
      ) => {
        if (!rawDate) return;
        const dateKey = getIstDateKey(rawDate);
        if (diffIstCalendarDays(dateKey, todayDateKey) < 0) return;
        const existing = byDate.get(dateKey);
        if (existing) {
          if (!existing.categories.includes(category)) {
            existing.categories.push(category);
          }
        } else {
          byDate.set(dateKey, { testDate: rawDate, categories: [category] });
        }
      };

      addOfficialDate(stu.twoWheelerTestDate, "TWO_WHEELER");
      addOfficialDate(stu.fourWheelerTestDate, "FOUR_WHEELER");

      for (const [dateKey, entry] of byDate.entries()) {
        const dedupeKey = `${stu.id}:${dateKey}`;
        const dutyCtx = testDutyContextMap.get(dedupeKey);
        const has2W = entry.categories.includes("TWO_WHEELER");
        const has4W = entry.categories.includes("FOUR_WHEELER");
        const testType =
          has2W && has4W
            ? "Two-Wheeler & Four-Wheeler Driving Test"
            : has2W
              ? "Two-Wheeler Driving Test"
              : "Four-Wheeler Driving Test";

        testEntryMap.set(dedupeKey, {
          id: `${stu.id}-${dateKey}`,
          source: "OFFICIAL_RECORD",
          studentId: stu.id,
          studentCode: stu.studentCode,
          fullName: stu.user.fullName,
          avatarUrl: stu.user.avatarUrl,
          phone: stu.user.phone,
          status: stu.status,
          approvedAt: stu.approvedAt?.toISOString() ?? null,
          testDate: entry.testDate.toISOString(),
          startTime: dutyCtx?.startTime ?? null,
          endTime: dutyCtx?.endTime ?? null,
          testType,
          testLocation: stu.drivingTestLocation ?? dutyCtx?.location ?? null,
          vehicleCategories: entry.categories,
          daysRemaining: Math.max(0, diffIstCalendarDays(dateKey, todayDateKey)),
          preparationStatus: prepStatus,
          profileCard,
        });
      }
    }

    for (const d of upcomingTestDuties) {
      const dateKey = getIstDateKey(d.scheduledDate);
      const actType = (d.activityType ?? "DRIVING_TEST_ASSISTANCE") as InstructorActivityTypeValue;
      const dutyLabel = d.title?.trim() || ACTIVITY_TYPE_META[actType].label;

      for (const ds of d.dutyStudents) {
        const dedupeKey = `${ds.student.id}:${dateKey}`;
        if (testEntryMap.has(dedupeKey)) continue;

        const totalAllocated =
          (ds.student.course?.hPracticeSessions ?? 0) +
          (ds.student.course?.roadPracticeSessions ?? 0) +
          Math.max(0, ds.student.additionalClasses ?? 0);
        const profileCard = buildStudentProfileCardData({
          id: ds.student.id,
          fullName: ds.student.user.fullName,
          avatarUrl: ds.student.user.avatarUrl,
          address: ds.student.address,
          course: ds.student.course,
          additionalClasses: ds.student.additionalClasses,
          completedAttendanceCount: attendanceCountsMap.get(ds.student.id)?.completed ?? 0,
          twoWheelerTestDate: ds.student.twoWheelerTestDate,
          fourWheelerTestDate: ds.student.fourWheelerTestDate,
        });

        testEntryMap.set(dedupeKey, {
          id: ds.id,
          source: "DUTY",
          studentId: ds.student.id,
          studentCode: ds.student.studentCode,
          fullName: ds.student.user.fullName,
          avatarUrl: ds.student.user.avatarUrl,
          phone: ds.student.user.phone,
          status: ds.student.status,
          approvedAt: ds.student.approvedAt?.toISOString() ?? null,
          testDate: d.scheduledDate.toISOString(),
          startTime: d.startTime,
          endTime: d.endTime,
          testType: dutyLabel,
          testLocation: d.location ?? ds.student.drivingTestLocation ?? null,
          vehicleCategories: deriveVehicleCategories(ds.student.course?.vehicleCategory),
          daysRemaining: Math.max(0, diffIstCalendarDays(dateKey, todayDateKey)),
          preparationStatus: derivePreparationStatus(
            ds.student.progressRecords,
            ds.student.bookings,
            totalAllocated
          ),
          profileCard,
        });
      }
    }

    const upcomingTests = Array.from(testEntryMap.values()).sort((a, b) => {
      const tDiff = new Date(a.testDate).getTime() - new Date(b.testDate).getTime();
      if (tDiff !== 0) return tDiff;
      return (a.startTime ?? "").localeCompare(b.startTime ?? "");
    });

    // 3. Build H Queue Today (ONLY assigned students with today's H ground activity).
    // Strictly separate arrived/active queue entries from Expected (not yet arrived) and Absent.
    interface HQueueCandidate {
      item: HQueueEntryItem;
      startTime: string;
      createdAtMs: number;
    }
    const candidateByStudentCategory = new Map<string, HQueueCandidate>();

    const registerCandidate = (key: string, candidate: HQueueCandidate) => {
      const existing = candidateByStudentCategory.get(key);
      if (!existing) {
        candidateByStudentCategory.set(key, candidate);
        return;
      }
      // Prefer active/arrived status over expected/absent when deduplicating
      if (hQueueRank(candidate.item.status) > hQueueRank(existing.item.status)) {
        candidateByStudentCategory.set(key, candidate);
      }
    };

    for (const d of todayDuties) {
      if (d.taskStatus === "CANCELLED") continue;
      if (d.activityType !== "H_GROUND_PRACTICE" && d.activityType !== "H_TEST_ASSISTANCE") {
        continue;
      }
      const category: "H_PRACTICE" | "H_TEST" =
        d.activityType === "H_TEST_ASSISTANCE" ? "H_TEST" : "H_PRACTICE";

      for (const ds of d.dutyStudents) {
        if (ds.student.assignedInstructorId !== instructorId) continue;

        registerCandidate(`${ds.student.id}:${category}`, {
          startTime: d.startTime,
          createdAtMs: ds.createdAt.getTime(),
          item: {
            id: ds.id,
            source: "DUTY_STUDENT",
            code: d.sessionCode,
            queueNumber: ACTIVE_QUEUE_STATUSES.has(ds.hQueueStatus)
              ? ds.queueNumber ?? null
              : null,
            studentId: ds.student.id,
            studentCode: ds.student.studentCode,
            fullName: ds.student.user.fullName,
            avatarUrl: ds.student.user.avatarUrl,
            phone: ds.student.user.phone,
            scheduledArrivalTime: d.startTime,
            actualArrivalAt: ds.actualArrivalAt ? ds.actualArrivalAt.toISOString() : null,
            category,
            status: ds.hQueueStatus,
            location: d.location ?? null,
            notes: ds.notes ?? d.notes ?? null,
            profileCard: buildStudentProfileCardData({
              id: ds.student.id,
              fullName: ds.student.user.fullName,
              avatarUrl: ds.student.user.avatarUrl,
              address: ds.student.address,
              course: ds.student.course,
              additionalClasses: ds.student.additionalClasses,
              completedAttendanceCount: attendanceCountsMap.get(ds.student.id)?.completed ?? 0,
              twoWheelerTestDate: ds.student.twoWheelerTestDate,
              fourWheelerTestDate: ds.student.fourWheelerTestDate,
            }),
          },
        });
      }
    }

    for (const b of todayBookings) {
      if (b.status === "CANCELLED") continue;
      if (b.sessionType !== "H_PRACTICE") continue;
      if (!b.student || b.student.assignedInstructorId !== instructorId) continue;

      const resolvedStatus = resolveBookingHQueueStatus(b);
      registerCandidate(`${b.student.id}:H_PRACTICE`, {
        startTime: b.startTime,
        createdAtMs: b.createdAt.getTime(),
        item: {
          id: b.id,
          source: "BOOKING",
          code: b.bookingCode,
          queueNumber: ACTIVE_QUEUE_STATUSES.has(resolvedStatus)
            ? b.queuePosition ?? null
            : null,
          studentId: b.student.id,
          studentCode: b.student.studentCode,
          fullName: b.student.user.fullName,
          avatarUrl: b.student.user.avatarUrl,
          phone: b.student.user.phone,
          scheduledArrivalTime: b.startTime,
          actualArrivalAt: b.actualArrivalAt ? b.actualArrivalAt.toISOString() : null,
          category: "H_PRACTICE",
          status: resolvedStatus,
          location: b.location ?? null,
          notes: b.dailyStatusNote ?? b.notes ?? null,
          profileCard: buildStudentProfileCardData({
            id: b.student.id,
            fullName: b.student.user.fullName,
            avatarUrl: b.student.user.avatarUrl,
            address: b.student.address,
            course: b.student.course,
            additionalClasses: b.student.additionalClasses,
            completedAttendanceCount: attendanceCountsMap.get(b.student.id)?.completed ?? 0,
            twoWheelerTestDate: b.student.twoWheelerTestDate,
            fourWheelerTestDate: b.student.fourWheelerTestDate,
          }),
        },
      });
    }

    const allHCandidates = Array.from(candidateByStudentCategory.values());

    const activeCandidates = allHCandidates
      .filter((c) => ACTIVE_QUEUE_STATUSES.has(c.item.status))
      .sort((a, b) => {
        const posA = a.item.queueNumber ?? Number.MAX_SAFE_INTEGER;
        const posB = b.item.queueNumber ?? Number.MAX_SAFE_INTEGER;
        if (posA !== posB) return posA - posB;
        const arrA = a.item.actualArrivalAt ? new Date(a.item.actualArrivalAt).getTime() : Number.MAX_SAFE_INTEGER;
        const arrB = b.item.actualArrivalAt ? new Date(b.item.actualArrivalAt).getTime() : Number.MAX_SAFE_INTEGER;
        if (arrA !== arrB) return arrA - arrB;
        const timeCmp = a.startTime.localeCompare(b.startTime);
        if (timeCmp !== 0) return timeCmp;
        return a.createdAtMs - b.createdAtMs;
      });

    const hQueueToday: HQueueEntryItem[] = activeCandidates.map((c, idx) => ({
      ...c.item,
      queueNumber: c.item.queueNumber ?? idx + 1,
    }));

    const hQueueExpected: HQueueEntryItem[] = allHCandidates
      .filter((c) => c.item.status === "EXPECTED")
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.createdAtMs - b.createdAtMs)
      .map((c) => ({ ...c.item, queueNumber: null }));

    const hQueueAbsent: HQueueEntryItem[] = allHCandidates
      .filter((c) => c.item.status === "ABSENT")
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.createdAtMs - b.createdAtMs)
      .map((c) => ({ ...c.item, queueNumber: null }));

    // 4. Build Completed Today Tab (strictly exclude CANCELLED tasks)
    const completedToday = todayItems
      .filter((item) => item.status === "COMPLETED")
      .sort((a, b) => {
        const tA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
        const tB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
        if (tA !== tB) return tB - tA;
        return a.startTime.localeCompare(b.startTime);
      });

    return NextResponse.json({
      todayDateKey,
      todayItems,
      upcomingTests,
      hQueueToday,
      hQueueExpected,
      hQueueAbsent,
      completedToday,
      counts: {
        today: todayItems.length,
        upcomingTests: upcomingTests.length,
        hQueue: hQueueToday.length + hQueueExpected.length,
        hQueueActive: hQueueToday.length,
        hQueueExpected: hQueueExpected.length,
        hQueueAbsent: hQueueAbsent.length,
        completed: completedToday.length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
