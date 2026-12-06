"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Calendar,
  Car,
  Check,
  Clock,
  Eye,
  MapPin,
  Play,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
} from "@/components/mobile/MobilePrimitives";
import { StudentProfileModal } from "@/components/mobile/StudentProfileModal";
import {
  ActivityIcon,
  formatRemainingDaysLabel,
  InstructorScheduleTabs,
  ScheduleSkeleton,
  StudentAvatarThumb,
} from "@/components/instructor/ScheduleShared";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import {
  DUTY_TASK_STATUS_OPTIONS,
  H_QUEUE_STATUS_OPTIONS,
  type DutyTaskStatusValue,
  type HGroundQueueStatusValue,
  type InstructorSchedulePayload,
  type ScheduleTabKey,
  type TodayDutyItem,
} from "@/lib/portal/instructor-schedule";
import type { StudentProfileCardData } from "@/lib/portal/student-profile-card";
import {
  formatIstReadableDate,
  formatIstShortDate,
  formatIstTimestampTime,
  formatTime12h,
} from "@/lib/timezone";

export function MobileInstructorSchedule() {
  const [data, setData] = useState<InstructorSchedulePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [tab, setTab] = useState<ScheduleTabKey>("today");
  const [detailTarget, setDetailTarget] = useState<TodayDutyItem | null>(null);

  const profileCacheRef = useRef<Map<string, StudentProfileCardData>>(new Map());
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [activeProfile, setActiveProfile] = useState<StudentProfileCardData | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);

  const openStudentProfile = useCallback(
    async (studentId: string, preloaded?: StudentProfileCardData) => {
      if (!studentId) return;
      setActiveStudentId(studentId);
      setProfileModalOpen(true);
      setProfileError(null);

      if (preloaded) {
        profileCacheRef.current.set(studentId, preloaded);
        setActiveProfile(preloaded);
        setProfileLoading(false);
        return;
      }

      const cached = profileCacheRef.current.get(studentId);
      if (cached) {
        setActiveProfile(cached);
        setProfileLoading(false);
        return;
      }

      setActiveProfile(null);
      setProfileLoading(true);
      try {
        const res = await fetch(`/api/instructor/students/${studentId}`);
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error ?? "Failed to load student profile.");
        }
        const json = (await res.json()) as {
          student?: { profileCard?: StudentProfileCardData };
        };
        if (!json.student?.profileCard) {
          throw new Error("Student profile details unavailable.");
        }
        profileCacheRef.current.set(studentId, json.student.profileCard);
        setActiveProfile(json.student.profileCard);
      } catch (err) {
        setProfileError(
          err instanceof Error ? err.message : "Failed to load student profile."
        );
      } finally {
        setProfileLoading(false);
      }
    },
    []
  );

  const fetchSchedule = useCallback(async () => {
    const res = await fetch("/api/instructor/schedule");
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error ?? "Failed to load schedule.");
    }
    return (await res.json()) as InstructorSchedulePayload;
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const next = await fetchSchedule();
        setData(next);
        setDetailTarget((prev) => {
          if (!prev) return null;
          return next.todayItems.find((item) => item.id === prev.id && item.source === prev.source) ?? null;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load schedule.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fetchSchedule]
  );

  useEffect(() => {
    let active = true;
    fetchSchedule()
      .then((json) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load schedule.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSchedule]);

  async function updateTaskStatus(
    item: TodayDutyItem,
    status: DutyTaskStatusValue
  ) {
    setBusyId(item.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/instructor/schedule/tasks/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: item.source, status }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Unable to update task status.");
        return;
      }
      setActionSuccess(
        status === "COMPLETED"
          ? `${item.activityName} marked completed.`
          : `${item.activityName} updated to ${status.replace("_", " ").toLowerCase()}.`
      );
      await load(true);
    } finally {
      setBusyId(null);
    }
  }

  async function updateHQueueStatus(
    entryId: string,
    source: "BOOKING" | "DUTY_STUDENT",
    status: HGroundQueueStatusValue,
    studentName: string
  ) {
    setBusyId(entryId);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/instructor/schedule/h-queue/${entryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, status }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error ?? "Unable to update queue status.");
        return;
      }
      setActionSuccess(`${studentName} updated to ${status.toLowerCase()}.`);
      await load(true);
    } finally {
      setBusyId(null);
    }
  }

  const todaySubtitle = data
    ? formatIstReadableDate(data.todayDateKey)
    : "Daily task & ground management";

  return (
    <div className="space-y-4" data-testid="mobile-instructor-schedule">
      <MobilePageHeader
        title="My Schedule"
        subtitle={todaySubtitle}
      />

      <InstructorScheduleTabs
        value={tab}
        onChange={setTab}
        counts={data?.counts}
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {actionSuccess}
        </div>
      )}

      {loading ? (
        <ScheduleSkeleton />
      ) : error || !data ? (
        <ErrorState message={error ?? "Unable to load schedule."} onRetry={() => load()} />
      ) : tab === "today" ? (
        data.todayItems.length === 0 ? (
          <EmptyState
            title="No Duties Scheduled Today"
            description="Assigned road practices, ground duties, and sessions for today will appear here in chronological order."
          />
        ) : (
          <div className="space-y-3" data-testid="schedule-today-list">
            {data.todayItems.map((item) => {
              const studentSummary =
                item.students.length === 1
                  ? item.students[0].fullName
                  : item.students.length > 1
                    ? `${item.students.length} students assigned`
                    : item.guestName
                      ? item.guestName
                      : "General instructor duty";
              const isBusy = busyId === item.id;
              return (
                <div
                  key={`${item.source}-${item.id}`}
                  className="veena-card p-4 space-y-3"
                  data-testid={`today-card-${item.id}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/15 text-[#1E5BB8] flex items-center justify-center shrink-0">
                        <ActivityIcon activityType={item.activityType} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-[#102B50] leading-snug">
                          {item.activityName}
                        </h2>
                        <p className="text-xs font-medium text-[#1E5BB8] mt-0.5 inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E607A]">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      {studentSummary}
                    </span>
                    {item.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                        {item.location}
                      </span>
                    )}
                    {item.vehicle && (
                      <span className="inline-flex items-center gap-1">
                        <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
                        {item.vehicle.registrationNumber}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#102B50]/[0.06]">
                    {item.status === "SCHEDULED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateTaskStatus(item, "IN_PROGRESS")}
                        className="min-h-[38px] px-3 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start
                      </button>
                    )}
                    {(item.status === "SCHEDULED" || item.status === "IN_PROGRESS") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateTaskStatus(item, "COMPLETED")}
                        className="min-h-[38px] px-3.5 veena-btn-primary text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Complete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailTarget(item)}
                      data-testid={`view-details-${item.id}`}
                      className="ml-auto min-h-[38px] px-3 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : tab === "upcoming_test" ? (
        data.upcomingTests.length === 0 ? (
          <EmptyState
            title="No Upcoming Tests"
            description="Upcoming driving tests for your assigned students will appear here sorted by nearest test date."
          />
        ) : (
          <div className="space-y-4" data-testid="schedule-upcoming-tests-list">
            {data.upcomingTests.map((test) => (
              <StudentMiniProfileCard
                key={`${test.source}-${test.id}`}
                student={{
                  id: test.studentId,
                  status: test.status ?? null,
                  approvedAt: test.approvedAt ?? null,
                  user: {
                    fullName: test.fullName,
                    phone: test.phone ?? null,
                    avatarUrl: test.avatarUrl,
                  },
                  profileCard: test.profileCard,
                }}
                profileHref={`/instructor/students/${test.studentId}`}
                testId={`upcoming-test-card-${test.studentId}`}
                topBadge={
                  <>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#4E607A]">
                      <span className="font-semibold text-[#102B50]">{test.testType}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#1E5BB8]">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatIstShortDate(test.testDate)}
                        {test.startTime ? ` • ${formatTime12h(test.startTime)}` : ""}
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#102B50] text-white text-[11px] font-semibold whitespace-nowrap shrink-0">
                      {formatRemainingDaysLabel(test.daysRemaining)}
                    </span>
                  </>
                }
              />
            ))}
          </div>
        )
      ) : tab === "h_queue" ? (
        data.hQueueToday.length === 0 &&
        data.hQueueExpected.length === 0 &&
        data.hQueueAbsent.length === 0 ? (
          <EmptyState
            title="H Queue Empty Today"
            description="Only your assigned students scheduled for H practice or H testing today appear in this ground queue."
          />
        ) : (
          <div className="space-y-4" data-testid="schedule-h-queue-list">
            {/* Operational Status Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div className="veena-card p-2.5 text-center">
                <p className="text-base font-semibold text-[#102B50]">{data.hQueueToday.length}</p>
                <p className="text-[10px] font-semibold text-[#4E607A]">Active Queue</p>
              </div>
              <div className="veena-card p-2.5 text-center bg-[#E6F0FD]/45">
                <p className="text-base font-semibold text-[#1E5BB8]">{data.hQueueExpected.length}</p>
                <p className="text-[10px] font-semibold text-[#4E607A]">Expected</p>
              </div>
              <div className="veena-card p-2.5 text-center">
                <p className="text-base font-semibold text-[#B83B37]">{data.hQueueAbsent.length}</p>
                <p className="text-[10px] font-semibold text-[#4E607A]">Absent</p>
              </div>
            </div>

            {/* Active Ground Queue (Only Arrived / Waiting / Practising / Completed) */}
            <div className="space-y-2.5" data-testid="h-queue-active-section">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                  Active Ground Queue ({data.hQueueToday.length})
                </h2>
              </div>
              {data.hQueueToday.length === 0 ? (
                <div className="veena-card p-4 text-xs text-[#4E607A]">
                  No students have arrived at the ground yet. Mark an expected student as Arrived to place them into the active queue.
                </div>
              ) : (
                data.hQueueToday.map((entry, idx) => {
                  const isBusy = busyId === entry.id;
                  const actualArrivalText = formatIstTimestampTime(entry.actualArrivalAt);
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-4 space-y-3"
                      data-testid={`h-queue-card-${entry.id}`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(entry.studentId, entry.profileCard)}
                          className="flex items-center gap-3 min-w-0 text-left"
                        >
                          <span className="h-8 w-8 rounded-xl bg-[#102B50] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            #{entry.queueNumber ?? idx + 1}
                          </span>
                          <StudentAvatarThumb
                            fullName={entry.fullName}
                            avatarUrl={entry.avatarUrl}
                            sizeClass="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-[#1E5BB8]">
                              {entry.studentCode} • {entry.category === "H_TEST" ? "H Test" : "H Practice"}
                            </span>
                            <h3 className="text-sm font-semibold text-[#102B50] leading-snug">
                              {entry.fullName}
                            </h3>
                          </div>
                        </button>
                        <StatusBadge status={entry.status} />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E607A]">
                        {entry.scheduledArrivalTime && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#1E5BB8]" />
                            Scheduled: {formatTime12h(entry.scheduledArrivalTime)}
                          </span>
                        )}
                        {actualArrivalText && (
                          <span className="inline-flex items-center gap-1 text-[#102B50] font-medium">
                            <Check className="h-3.5 w-3.5 text-[#1E5BB8]" />
                            Arrived: {actualArrivalText}
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#102B50]/[0.06] space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7C8CA3]">
                          Update Queue Status
                        </p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {H_QUEUE_STATUS_OPTIONS.map((opt) => {
                            const isSelected = entry.status === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={isBusy}
                                data-testid={`h-queue-status-${entry.id}-${opt.value}`}
                                onClick={() =>
                                  updateHQueueStatus(
                                    entry.id,
                                    entry.source,
                                    opt.value,
                                    entry.fullName
                                  )
                                }
                                className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold transition ${
                                  isSelected
                                    ? "bg-[#102B50] text-white shadow-xs"
                                    : "bg-[#F0F5FC] text-[#4E607A] border border-white hover:text-[#102B50]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Expected Today Subsection (Not Yet Arrived) */}
            {data.hQueueExpected.length > 0 && (
              <div className="space-y-2.5" data-testid="h-queue-expected-section">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4E607A]">
                  Expected Today — Not Yet Arrived ({data.hQueueExpected.length})
                </h2>
                {data.hQueueExpected.map((entry) => {
                  const isBusy = busyId === entry.id;
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-4 space-y-3"
                      data-testid={`h-queue-expected-card-${entry.id}`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(entry.studentId, entry.profileCard)}
                          className="flex items-center gap-3 min-w-0 text-left"
                        >
                          <StudentAvatarThumb
                            fullName={entry.fullName}
                            avatarUrl={entry.avatarUrl}
                            sizeClass="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-[#1E5BB8]">
                              {entry.studentCode} • {entry.category === "H_TEST" ? "H Test" : "H Practice"}
                            </span>
                            <h3 className="text-sm font-semibold text-[#102B50] leading-snug">
                              {entry.fullName}
                            </h3>
                            {entry.scheduledArrivalTime && (
                              <p className="text-xs text-[#4E607A] inline-flex items-center gap-1 mt-0.5">
                                <Clock className="h-3.5 w-3.5 text-[#1E5BB8]" />
                                Scheduled: {formatTime12h(entry.scheduledArrivalTime)}
                              </p>
                            )}
                          </div>
                        </button>
                        <StatusBadge status={entry.status} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#102B50]/[0.06]">
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`h-queue-status-${entry.id}-ARRIVED`}
                          onClick={() =>
                            updateHQueueStatus(entry.id, entry.source, "ARRIVED", entry.fullName)
                          }
                          className="min-h-[38px] veena-btn-primary text-xs font-semibold"
                        >
                          Mark Arrived
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`h-queue-status-${entry.id}-ABSENT`}
                          onClick={() =>
                            updateHQueueStatus(entry.id, entry.source, "ABSENT", entry.fullName)
                          }
                          className="min-h-[38px] rounded-xl bg-red-50 text-[#B83B37] border border-red-200/70 text-xs font-semibold"
                        >
                          Mark Absent
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Absent Subsection */}
            {data.hQueueAbsent.length > 0 && (
              <div className="space-y-2" data-testid="h-queue-absent-section">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#B83B37]">
                  Absent Today ({data.hQueueAbsent.length})
                </h2>
                {data.hQueueAbsent.map((entry) => {
                  const isBusy = busyId === entry.id;
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-3.5 flex items-center justify-between gap-2"
                      data-testid={`h-queue-absent-card-${entry.id}`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#102B50] leading-snug">
                          {entry.fullName} ({entry.studentCode})
                        </p>
                        <p className="text-[11px] text-[#4E607A]">
                          {entry.category === "H_TEST" ? "H Test" : "H Practice"}
                          {entry.scheduledArrivalTime
                            ? ` • ${formatTime12h(entry.scheduledArrivalTime)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status="ABSENT" />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            updateHQueueStatus(entry.id, entry.source, "ARRIVED", entry.fullName)
                          }
                          className="px-2.5 py-1.5 rounded-xl veena-btn-secondary text-[11px] font-semibold"
                        >
                          Arrived
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : data.completedToday.length === 0 ? (
        <EmptyState
          title="No Completed Duties Yet Today"
          description="Completed road practice sessions, H ground duties, and test assistance tasks from today will appear here."
        />
      ) : (
        <div className="space-y-3" data-testid="schedule-completed-list">
          {data.completedToday.map((item) => {
            const completedTime = formatIstTimestampTime(item.completedAt);
            const studentLabel =
              item.students.length > 0
                ? item.students.map((s) => s.fullName).join(", ")
                : item.guestName ?? "General duty";
            return (
              <div
                key={`${item.source}-${item.id}`}
                className="veena-card p-4 space-y-2.5"
                data-testid={`completed-card-${item.id}`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                      <ActivityIcon activityType={item.activityType} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[#102B50] leading-snug">
                        {item.activityName}
                      </h2>
                      <p className="text-xs text-[#4E607A]">
                        Scheduled: {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                      </p>
                      {completedTime && (
                        <p className="text-[11px] font-semibold text-[#1E5BB8] mt-0.5">
                          Completed at {completedTime}
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusBadge status="COMPLETED" />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#102B50]/[0.06] text-xs text-[#4E607A]">
                  <span className="truncate">{studentLabel}</span>
                  <button
                    type="button"
                    onClick={() => setDetailTarget(item)}
                    className="shrink-0 font-semibold text-[#1E5BB8]"
                  >
                    View Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Duty / Session Details Bottom Sheet */}
      <MobileBottomSheet
        open={detailTarget !== null}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.activityName ?? "Activity Details"}
        subtitle={
          detailTarget
            ? `${formatTime12h(detailTarget.startTime)} – ${formatTime12h(detailTarget.endTime)}`
            : undefined
        }
      >
        {detailTarget && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-[#1E5BB8]">
                {detailTarget.code}
              </span>
              <StatusBadge status={detailTarget.status} />
            </div>

            <div className="rounded-2xl bg-white/85 border border-white p-3.5 space-y-2 text-xs text-[#4E607A]">
              {detailTarget.location && (
                <div className="flex items-center gap-2 text-[#102B50]">
                  <MapPin className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                  <span>{detailTarget.location}</span>
                </div>
              )}
              {detailTarget.vehicle && (
                <div className="flex items-center gap-2 text-[#102B50]">
                  <Car className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                  <span>
                    {detailTarget.vehicle.registrationNumber} • {detailTarget.vehicle.makeModel}
                  </span>
                </div>
              )}
              {detailTarget.notes && (
                <p className="text-[#102B50] pt-1 border-t border-[#102B50]/[0.06]">
                  {detailTarget.notes}
                </p>
              )}
              {!detailTarget.location && !detailTarget.vehicle && !detailTarget.notes && (
                <p>No additional location or instructions recorded.</p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#102B50]">
                Assigned Students ({detailTarget.studentCount})
              </h3>
              {detailTarget.students.length === 0 ? (
                <p className="text-xs text-[#4E607A]">
                  {detailTarget.guestName ?? "No specific students assigned to this duty."}
                </p>
              ) : (
                <div className="space-y-2">
                  {detailTarget.students.map((stu) => (
                    <div
                      key={stu.id}
                      className="rounded-2xl bg-white/85 border border-white p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StudentAvatarThumb
                          fullName={stu.fullName}
                          avatarUrl={stu.avatarUrl}
                          sizeClass="h-9 w-9"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#102B50] truncate">
                            {stu.fullName}
                          </p>
                          <p className="text-[11px] text-[#4E607A]">{stu.studentCode}</p>
                        </div>
                      </div>
                      {stu.canOpenProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTarget(null);
                            void openStudentProfile(stu.id);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#E6F0FD] text-[#102B50] text-[11px] font-semibold shrink-0"
                        >
                          Profile
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#102B50]/[0.06]">
              <p className="text-xs font-semibold text-[#102B50]">Update Task Status</p>
              <div className="grid grid-cols-2 gap-2">
                {DUTY_TASK_STATUS_OPTIONS.map((opt) => {
                  const active = detailTarget.status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busyId === detailTarget.id}
                      onClick={() => updateTaskStatus(detailTarget, opt.value)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
                        active
                          ? "bg-[#102B50] text-white"
                          : "veena-btn-secondary text-[#102B50]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </MobileBottomSheet>

      <StudentProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        profile={activeProfile}
        loading={profileLoading}
        error={profileError}
        onRetry={
          activeStudentId
            ? () => {
                profileCacheRef.current.delete(activeStudentId);
                void openStudentProfile(activeStudentId);
              }
            : undefined
        }
      />
    </div>
  );
}
