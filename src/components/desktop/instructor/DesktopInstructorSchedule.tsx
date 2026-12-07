"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Car,
  Check,
  Clock,
  Eye,
  MapPin,
  Play,
  Users,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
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
import {
  formatIstReadableDate,
  formatIstShortDate,
  formatIstTimestampTime,
  formatTime12h,
} from "@/lib/timezone";

export function DesktopInstructorSchedule() {
  const [data, setData] = useState<InstructorSchedulePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [tab, setTab] = useState<ScheduleTabKey>("today");
  const [detailTarget, setDetailTarget] = useState<TodayDutyItem | null>(null);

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
        if (active) {
          setData(json);
          setError(null);
        }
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

  return (
    <div className="space-y-6" data-testid="desktop-instructor-schedule">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">My Daily Schedule</h1>
          <p className="text-sm text-[#4E607A]">
            {data
              ? `${formatIstReadableDate(data.todayDateKey)} • Daily duties, upcoming tests, and H ground queue`
              : "Manage daily operational duties, upcoming tests, and H ground queue."}
          </p>
        </div>
      </div>

      <div className="max-w-2xl">
        <InstructorScheduleTabs
          value={tab}
          onChange={setTab}
          counts={data?.counts}
        />
      </div>

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37] flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-4 py-3 text-xs font-semibold text-[#102B50] flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {detailTarget && (
        <div className="veena-panel p-5 space-y-4 border-[#1E5BB8]/25">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                <ActivityIcon activityType={detailTarget.activityType} className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-[#102B50]">
                    {detailTarget.activityName}
                  </h2>
                  <span className="text-xs font-mono text-[#1E5BB8]">{detailTarget.code}</span>
                  <StatusBadge status={detailTarget.status} />
                </div>
                <p className="text-xs text-[#4E607A] mt-0.5">
                  {formatTime12h(detailTarget.startTime)} – {formatTime12h(detailTarget.endTime)}
                  {detailTarget.location ? ` • ${detailTarget.location}` : ""}
                  {detailTarget.vehicle ? ` • ${detailTarget.vehicle.registrationNumber}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDetailTarget(null)}
              className="p-2 rounded-xl veena-btn-secondary text-[#4E607A]"
              aria-label="Close details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {detailTarget.notes && (
            <p className="text-xs text-[#102B50] bg-[#F0F5FC] rounded-xl px-3.5 py-2.5">
              {detailTarget.notes}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#102B50]">
                Assigned Students ({detailTarget.studentCount})
              </p>
              {detailTarget.students.length === 0 ? (
                <p className="text-xs text-[#4E607A]">
                  {detailTarget.guestName ?? "General instructor duty (no students attached)."}
                </p>
              ) : (
                <div className="space-y-2">
                  {detailTarget.students.map((stu) => (
                    <div
                      key={stu.id}
                      className="rounded-xl bg-[#F0F5FC]/85 border border-white p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StudentAvatarThumb
                          fullName={stu.fullName}
                          avatarUrl={stu.avatarUrl}
                          sizeClass="h-8 w-8"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#102B50] truncate">{stu.fullName}</p>
                          <p className="text-[11px] text-[#4E607A]">{stu.studentCode}</p>
                        </div>
                      </div>
                      {stu.canOpenProfile && (
                        <Link
                          href={`/instructor/students/${stu.id}`}
                          className="px-2.5 py-1 rounded-lg bg-[#E6F0FD] text-[#102B50] text-[11px] font-semibold shrink-0 hover:bg-[#1E5BB8] hover:text-white transition"
                        >
                          Open Profile
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#102B50]">Update Status</p>
              <div className="flex flex-wrap gap-2">
                {DUTY_TASK_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={busyId === detailTarget.id}
                    onClick={() => updateTaskStatus(detailTarget, opt.value)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                      detailTarget.status === opt.value
                        ? "bg-[#102B50] text-white"
                        : "veena-btn-secondary text-[#102B50]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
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
            description="Your assigned driving practices, ground supervision, and test assistance duties for today will appear here."
          />
        ) : (
          <div className="space-y-3" data-testid="schedule-today-list">
            {data.todayItems.map((item) => {
              const studentLabel =
                item.students.length === 1
                  ? item.students[0].fullName
                  : item.students.length > 1
                    ? `${item.students.length} assigned students`
                    : item.guestName ?? "General instructor duty";
              const isBusy = busyId === item.id;
              return (
                <div
                  key={`${item.source}-${item.id}`}
                  className="veena-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  data-testid={`today-card-${item.id}`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="h-11 w-11 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/15 text-[#1E5BB8] flex items-center justify-center shrink-0">
                      <ActivityIcon activityType={item.activityType} className="h-5 w-5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-[#102B50]">
                          {item.activityName}
                        </h2>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4E607A]">
                        <span className="inline-flex items-center gap-1 font-medium text-[#1E5BB8]">
                          <Clock className="h-3.5 w-3.5" />
                          {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#1E5BB8]" />
                          {studentLabel}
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
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === "SCHEDULED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateTaskStatus(item, "IN_PROGRESS")}
                        className="px-3 py-2 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white inline-flex items-center gap-1 transition"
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
                        className="px-3.5 py-2 veena-btn-primary text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Complete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailTarget(item)}
                      data-testid={`view-details-${item.id}`}
                      className="px-3.5 py-2 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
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
            title="No Upcoming Driving Tests"
            description="Upcoming driving tests for students assigned to you will appear here ordered by nearest date."
          />
        ) : (
          <div className="space-y-5 max-w-[820px]" data-testid="schedule-upcoming-tests-list">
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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4E607A]">
                      <span className="font-semibold text-[#102B50]">{test.testType}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#1E5BB8]">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatIstShortDate(test.testDate)}
                        {test.startTime ? ` • ${formatTime12h(test.startTime)}` : ""}
                      </span>
                      {test.testLocation && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                          {test.testLocation}
                        </span>
                      )}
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
            description="Only your assigned students scheduled for today's H practice or H testing appear in this queue."
          />
        ) : (
          <div className="space-y-5" data-testid="schedule-h-queue-list">
            {/* Operational Status Summary */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {[
                ["Active Queue", data.hQueueToday.length, "text-[#102B50]"],
                [
                  "Practising",
                  data.hQueueToday.filter((q) => q.status === "PRACTISING").length,
                  "text-[#1E5BB8]",
                ],
                [
                  "Waiting",
                  data.hQueueToday.filter((q) => q.status === "WAITING").length,
                  "text-[#9B6B16]",
                ],
                [
                  "Arrived",
                  data.hQueueToday.filter((q) => q.status === "ARRIVED").length,
                  "text-[#102B50]",
                ],
                ["Expected", data.hQueueExpected.length, "text-[#4E607A]"],
                ["Absent", data.hQueueAbsent.length, "text-[#B83B37]"],
              ].map(([label, val, color]) => (
                <div key={String(label)} className="veena-card p-3 text-center">
                  <p className={`text-xl font-light ${color}`}>{val}</p>
                  <p className="text-[11px] font-medium text-[#4E607A]">{label}</p>
                </div>
              ))}
            </div>

            {/* Active Ground Queue */}
            <div className="space-y-3" data-testid="h-queue-active-section">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
                Active Ground Queue ({data.hQueueToday.length})
              </h2>
              {data.hQueueToday.length === 0 ? (
                <div className="veena-card p-5 text-xs text-[#4E607A]">
                  No students have arrived at the ground yet. Mark an expected student as Arrived to place them into the active queue.
                </div>
              ) : (
                data.hQueueToday.map((entry, idx) => {
                  const isBusy = busyId === entry.id;
                  const actualArrivalText = formatIstTimestampTime(entry.actualArrivalAt);
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                      data-testid={`h-queue-card-${entry.id}`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span className="h-9 w-9 rounded-xl bg-[#102B50] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          #{entry.queueNumber ?? idx + 1}
                        </span>
                        <StudentAvatarThumb
                          fullName={entry.fullName}
                          avatarUrl={entry.avatarUrl}
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/instructor/students/${entry.studentId}`}
                              className="text-sm font-semibold text-[#102B50] hover:text-[#1E5BB8]"
                            >
                              {entry.fullName}
                            </Link>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F0F5FC] text-[#4E607A]">
                              {entry.studentCode}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#1E5BB8]">
                              {entry.category === "H_TEST" ? "H Test" : "H Practice"}
                            </span>
                            <StatusBadge status={entry.status} />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4E607A]">
                            {entry.scheduledArrivalTime && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-[#1E5BB8]" />
                                Scheduled: {formatTime12h(entry.scheduledArrivalTime)}
                              </span>
                            )}
                            {actualArrivalText && (
                              <span className="inline-flex items-center gap-1 font-medium text-[#102B50]">
                                <Check className="h-3.5 w-3.5 text-[#1E5BB8]" />
                                Arrived: {actualArrivalText}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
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
                  );
                })
              )}
            </div>

            {/* Expected Today Subsection */}
            {data.hQueueExpected.length > 0 && (
              <div className="space-y-3" data-testid="h-queue-expected-section">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4E607A]">
                  Expected Today — Not Yet Arrived ({data.hQueueExpected.length})
                </h2>
                {data.hQueueExpected.map((entry) => {
                  const isBusy = busyId === entry.id;
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      data-testid={`h-queue-expected-card-${entry.id}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StudentAvatarThumb
                          fullName={entry.fullName}
                          avatarUrl={entry.avatarUrl}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/instructor/students/${entry.studentId}`}
                              className="text-sm font-semibold text-[#102B50] hover:text-[#1E5BB8]"
                            >
                              {entry.fullName}
                            </Link>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F0F5FC] text-[#4E607A]">
                              {entry.studentCode}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#1E5BB8]">
                              {entry.category === "H_TEST" ? "H Test" : "H Practice"}
                            </span>
                            <StatusBadge status="EXPECTED" />
                          </div>
                          {entry.scheduledArrivalTime && (
                            <p className="text-xs text-[#4E607A] inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#1E5BB8]" />
                              Scheduled: {formatTime12h(entry.scheduledArrivalTime)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`h-queue-status-${entry.id}-ARRIVED`}
                          onClick={() =>
                            updateHQueueStatus(entry.id, entry.source, "ARRIVED", entry.fullName)
                          }
                          className="px-3.5 py-2 veena-btn-primary text-xs font-semibold"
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
                          className="px-3 py-2 rounded-xl bg-red-50 text-[#B83B37] text-xs font-semibold"
                        >
                          Absent
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Absent Subsection */}
            {data.hQueueAbsent.length > 0 && (
              <div className="space-y-2.5" data-testid="h-queue-absent-section">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#B83B37]">
                  Absent Today ({data.hQueueAbsent.length})
                </h2>
                {data.hQueueAbsent.map((entry) => {
                  const isBusy = busyId === entry.id;
                  return (
                    <div
                      key={`${entry.source}-${entry.id}`}
                      className="veena-card p-3.5 flex items-center justify-between gap-3"
                      data-testid={`h-queue-absent-card-${entry.id}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-sm font-semibold text-[#102B50]">
                          {entry.fullName}
                        </span>
                        <span className="text-xs text-[#4E607A]">{entry.studentCode}</span>
                        <StatusBadge status="ABSENT" />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          updateHQueueStatus(entry.id, entry.source, "ARRIVED", entry.fullName)
                        }
                        className="px-3 py-1.5 rounded-xl veena-btn-secondary text-xs font-semibold"
                      >
                        Mark Arrived
                      </button>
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
          description="Duties and sessions you mark completed today will appear here immediately."
        />
      ) : (
        <div className="space-y-3" data-testid="schedule-completed-list">
          {data.completedToday.map((item) => {
            const completedTime = formatIstTimestampTime(item.completedAt);
            const studentLabel =
              item.students.length > 0
                ? item.students.map((s) => `${s.fullName} (${s.studentCode})`).join(", ")
                : item.guestName ?? "General instructor duty";
            return (
              <div
                key={`${item.source}-${item.id}`}
                className="veena-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                data-testid={`completed-card-${item.id}`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="h-10 w-10 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                    <ActivityIcon activityType={item.activityType} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#102B50]">
                        {item.activityName}
                      </h2>
                      <StatusBadge status="COMPLETED" />
                    </div>
                    <p className="text-xs text-[#4E607A]">
                      Scheduled: {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                      {completedTime ? ` • Completed at ${completedTime}` : ""}
                    </p>
                    <p className="text-xs text-[#102B50] truncate">{studentLabel}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailTarget(item)}
                  className="px-3.5 py-2 veena-btn-secondary text-xs font-semibold shrink-0 inline-flex items-center gap-1"
                >
                  <Eye className="h-3.5 w-3.5 text-[#1E5BB8]" />
                  View Details
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
