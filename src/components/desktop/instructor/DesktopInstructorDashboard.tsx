"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarCheck,
  Car,
  Check,
  ClipboardCheck,
  Clock,
  Play,
  Users,
} from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface BookingItem {
  id: string;
  bookingCode: string;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  student: {
    id: string;
    studentCode: string;
    user: { fullName: string; phone: string; avatarUrl?: string | null };
  };
  vehicle?: { registrationNumber: string; makeModel: string } | null;
}

interface InstructorDashboardData {
  instructor: {
    id: string;
    instructorCode: string;
    isAvailable: boolean;
    user: { fullName: string };
    vehicles: Array<{ registrationNumber: string; makeModel: string; status: string }>;
    students: Array<{ id: string; studentCode: string; user: { fullName: string } }>;
    bookings: BookingItem[];
  };
  metrics: {
    totalAssignedStudents: number;
    todayAssignedStudents: number;
    upcomingSessionsCount: number;
    completedTodayCount: number;
    practisingCount: number;
    waitingCount: number;
    attendanceSummary: {
      present: number;
      late: number;
      absent: number;
      total: number;
    };
  };
  nextSession: BookingItem | null;
  todayBookings: BookingItem[];
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  unreadNotificationsCount: number;
}

export function DesktopInstructorDashboard() {
  const [data, setData] = useState<InstructorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    const res = await fetch("/api/instructor/dashboard?scope=summary");
    if (!res.ok) throw new Error("Failed to load instructor dashboard.");
    return (await res.json()) as InstructorDashboardData;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchDashboard();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((json) => {
        if (active) {
          setData(json);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  async function quickStatus(bookingId: string, payload: Record<string, unknown>) {
    setActionError(null);
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(errJson.error ?? "Unable to update session.");
      return;
    }
    setData(await fetchDashboard());
  }

  if (loading) return <LoadingState label="Loading Instructor Dashboard..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const { instructor, metrics, nextSession, todayBookings, notifications, unreadNotificationsCount } = data;
  const completedAll = instructor.bookings.filter((b) => b.status === "COMPLETED").length;
  const totalBookings = instructor.bookings.length;
  const completionPct = totalBookings > 0 ? Math.round((completedAll / totalBookings) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">
            Welcome, {instructor.user.fullName}
          </h1>
          <p className="text-sm text-[#4E607A]">
            {instructor.instructorCode} • {metrics.totalAssignedStudents} assigned students
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={instructor.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />
          <Link
            href="/instructor/schedule"
            className="px-4 py-2 veena-btn-primary !rounded-full text-xs font-semibold"
          >
            Open Daily Schedule
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37] flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's Students"
          value={metrics.todayAssignedStudents}
          subtitle={`${metrics.upcomingSessionsCount} upcoming sessions`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          title="Completed Today"
          value={metrics.completedTodayCount}
          subtitle={`/ ${todayBookings.length} today`}
          percentage={completionPct}
          icon={<CalendarCheck className="h-4 w-4" />}
          accent="light-blue"
        />
        <StatCard
          title="Active Track Status"
          value={metrics.practisingCount}
          subtitle={`practising • ${metrics.waitingCount} waiting`}
          icon={<Clock className="h-4 w-4" />}
        />
        <StatCard
          title="Attendance Present"
          value={metrics.attendanceSummary.present}
          subtitle={`/ ${metrics.attendanceSummary.total} marked (${metrics.attendanceSummary.late} late)`}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
      </div>

      {/* Next Scheduled Session Highlight */}
      <div className="veena-panel p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-br from-white/85 to-[#E6F0FD]/45">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
            Next Scheduled Session
          </span>
          {nextSession ? (
            <>
              <h2 className="text-lg font-semibold text-[#102B50]">
                {nextSession.student.user.fullName} ({nextSession.student.studentCode})
              </h2>
              <p className="text-xs text-[#4E607A]">
                {nextSession.sessionType.replace("_", " ")} •{" "}
                {new Date(nextSession.scheduledDate).toLocaleDateString()} • {nextSession.startTime}–
                {nextSession.endTime}
                {nextSession.vehicle ? ` • ${nextSession.vehicle.registrationNumber}` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-[#4E607A]">No upcoming sessions scheduled.</p>
          )}
        </div>

        {nextSession && (
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={nextSession.dailyStatus} />
            <button
              type="button"
              onClick={() => quickStatus(nextSession.id, { dailyStatus: "CALLED" })}
              className="px-3.5 py-2 rounded-xl bg-amber-50 text-[#9B6B16] text-xs font-semibold hover:bg-amber-100"
            >
              Call Student
            </button>
            <button
              type="button"
              onClick={() => quickStatus(nextSession.id, { dailyStatus: "PRACTISING" })}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold hover:bg-[#1E5BB8] hover:text-white"
            >
              <Play className="h-3.5 w-3.5" />
              Start Practice
            </button>
            <button
              type="button"
              onClick={() =>
                quickStatus(nextSession.id, { status: "COMPLETED", dailyStatus: "COMPLETED" })
              }
              className="inline-flex items-center gap-1 px-3.5 py-2 veena-btn-primary text-xs font-semibold"
            >
              <Check className="h-3.5 w-3.5" />
              Complete
            </button>
          </div>
        )}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 veena-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[#102B50]">
              Today&apos;s Assigned Sessions ({todayBookings.length})
            </h2>
            <Link
              href="/instructor/schedule"
              className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
            >
              Full Schedule & Queue →
            </Link>
          </div>

          {todayBookings.length === 0 ? (
            <p className="text-sm text-[#4E607A] py-6 text-center">
              No sessions scheduled for today. Check upcoming sessions in My Schedule.
            </p>
          ) : (
            <div className="space-y-2.5">
              {todayBookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl bg-white/55 border border-white/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <Link
                      href={`/instructor/students/${b.student.id}`}
                      className="text-sm font-semibold text-[#102B50] hover:text-[#1E5BB8]"
                    >
                      {b.student.user.fullName} • {b.sessionType.replace("_", " ")}
                    </Link>
                    <p className="text-xs text-[#4E607A]">
                      {b.student.studentCode} • {b.startTime}–{b.endTime}
                      {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={b.dailyStatus} />
                    {b.status !== "COMPLETED" && (
                      <button
                        type="button"
                        onClick={() =>
                          quickStatus(b.id, { status: "COMPLETED", dailyStatus: "COMPLETED" })
                        }
                        className="px-3 py-1.5 veena-btn-primary text-xs font-semibold"
                      >
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="veena-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#102B50]">Assigned Vehicle</h2>
            {instructor.vehicles.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No vehicle assigned yet.</p>
            ) : (
              instructor.vehicles.map((v) => (
                <div
                  key={v.registrationNumber}
                  className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <Car className="h-5 w-5 text-[#1E5BB8]" />
                    <div>
                      <p className="text-xs font-semibold text-[#102B50]">{v.registrationNumber}</p>
                      <p className="text-[11px] text-[#4E607A]">{v.makeModel}</p>
                    </div>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))
            )}
          </div>

          <div className="veena-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#102B50]">Recent Notifications</h2>
                {unreadNotificationsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[10px] font-semibold">
                    {unreadNotificationsCount} new
                  </span>
                )}
              </div>
              <Link
                href="/instructor/notifications"
                className="text-xs font-semibold text-[#1E5BB8] hover:underline"
              >
                View All
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No recent notifications.</p>
            ) : (
              notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="text-xs border-l-2 border-[#1E5BB8] pl-3 py-0.5 flex items-start gap-2">
                  <Bell className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#102B50]">{n.title}</p>
                    <p className="text-[#4E607A] mt-0.5">{n.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
