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
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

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
    canEditProfile?: boolean;
    user: { fullName: string };
    vehicles: Array<{ registrationNumber: string; makeModel: string; status: string }>;
    students: Array<{ id: string }>;
  };
  metrics: {
    totalAssignedStudents: number;
    todayAssignedStudents: number;
    upcomingSessionsCount: number;
    completedTodayCount: number;
    practisingCount: number;
    waitingCount: number;
    attendanceSummary: { present: number; late: number; absent: number; total: number };
  };
  nextSession: BookingItem | null;
  todayBookings: BookingItem[];
  notifications: Array<{ id: string; title: string; message: string; isRead: boolean }>;
  unreadNotificationsCount: number;
}

export function MobileInstructorDashboard() {
  const [data, setData] = useState<InstructorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingAvail, setTogglingAvail] = useState(false);

  const fetchDashboard = useCallback(async () => {
    const res = await fetch("/api/instructor/dashboard?scope=summary");
    if (!res.ok) throw new Error("Failed to load instructor dashboard.");
    return (await res.json()) as InstructorDashboardData;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchDashboard());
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
        if (active) setData(json);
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
    await load();
  }

  async function toggleAvailability() {
    if (!data || data.instructor.canEditProfile === false) return;
    setTogglingAvail(true);
    setActionError(null);
    try {
      const res = await fetch("/api/instructor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !data.instructor.isAvailable }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error ?? "Unable to change availability.");
        return;
      }
      await load();
    } finally {
      setTogglingAvail(false);
    }
  }

  if (loading) return <LoadingState label="Loading Instructor Dashboard..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const { instructor, metrics, nextSession, todayBookings, notifications, unreadNotificationsCount } =
    data;

  return (
    <div className="space-y-4" data-testid="mobile-instructor-dashboard">
      <MobilePageHeader
        title={`Welcome, ${instructor.user.fullName.split(" ")[0]}`}
        subtitle={`${instructor.instructorCode} • ${metrics.totalAssignedStudents} assigned students`}
        badge={<StatusBadge status={instructor.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />}
        action={
          <div className="flex items-center gap-2 w-full">
            <Link
              href="/instructor/schedule"
              className="flex-1 min-h-[40px] inline-flex items-center justify-center veena-btn-primary text-xs font-semibold"
            >
              Daily Schedule
            </Link>
            {instructor.canEditProfile !== false && (
              <button
                type="button"
                disabled={togglingAvail}
                onClick={toggleAvailability}
                className="min-h-[40px] px-3.5 veena-btn-secondary text-xs font-semibold"
              >
                {instructor.isAvailable ? "Go Busy" : "Go Available"}
              </button>
            )}
          </div>
        }
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}

      {/* Compact 2x2 KPI Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Today&apos;s Students</span>
            <Users className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">{metrics.todayAssignedStudents}</p>
          <p className="text-[11px] text-[#4E607A]">{metrics.upcomingSessionsCount} upcoming</p>
        </div>
        <div className="veena-card p-3.5 space-y-1 bg-[#E6F0FD]/45">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Completed Today</span>
            <CalendarCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">
            {metrics.completedTodayCount}
            <span className="text-xs text-[#4E607A]"> / {todayBookings.length}</span>
          </p>
        </div>
        <div className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Track Status</span>
            <Clock className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-sm font-semibold text-[#102B50]">
            {metrics.practisingCount} active • {metrics.waitingCount} wait
          </p>
        </div>
        <div className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Attendance</span>
            <ClipboardCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-sm font-semibold text-[#102B50]">
            {metrics.attendanceSummary.present} / {metrics.attendanceSummary.total} present
          </p>
        </div>
      </div>

      {/* Next Session Card */}
      <div className="veena-panel p-4 space-y-3 bg-gradient-to-br from-white/90 to-[#E6F0FD]/55">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
            Next Scheduled Session
          </span>
          {nextSession && <StatusBadge status={nextSession.dailyStatus} />}
        </div>
        {nextSession ? (
          <>
            <div>
              <Link
                href={`/instructor/students/${nextSession.student.id}`}
                className="text-base font-semibold text-[#102B50]"
              >
                {nextSession.student.user.fullName}
              </Link>
              <p className="text-xs text-[#4E607A] mt-0.5">
                {nextSession.sessionType.replace("_", " ")} • {nextSession.startTime}–
                {nextSession.endTime}
                {nextSession.vehicle ? ` • ${nextSession.vehicle.registrationNumber}` : ""}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => quickStatus(nextSession.id, { dailyStatus: "CALLED" })}
                className="min-h-[40px] rounded-xl bg-amber-50 text-[#9B6B16] text-xs font-semibold"
              >
                Call
              </button>
              <button
                type="button"
                onClick={() => quickStatus(nextSession.id, { dailyStatus: "PRACTISING" })}
                className="min-h-[40px] rounded-xl bg-[#E6F0FD] text-[#102B50] text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <Play className="h-3.5 w-3.5" />
                Start
              </button>
              <button
                type="button"
                onClick={() =>
                  quickStatus(nextSession.id, { status: "COMPLETED", dailyStatus: "COMPLETED" })
                }
                className="min-h-[40px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                <Check className="h-3.5 w-3.5" />
                Done
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-[#4E607A]">No upcoming sessions scheduled.</p>
        )}
      </div>

      {/* Today's Roster */}
      <div className="veena-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#102B50]">
            Today&apos;s Sessions ({todayBookings.length})
          </h2>
          <Link href="/instructor/schedule" className="text-xs font-semibold text-[#1E5BB8]">
            Full Queue →
          </Link>
        </div>
        {todayBookings.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No sessions scheduled for today.</p>
        ) : (
          <div className="space-y-2.5">
            {todayBookings.map((b) => (
              <div key={b.id} className="rounded-2xl bg-white/80 border border-white p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/instructor/students/${b.student.id}`}
                      className="text-xs font-semibold text-[#102B50] truncate block"
                    >
                      {b.student.user.fullName}
                    </Link>
                    <p className="text-[11px] text-[#4E607A]">
                      {b.sessionType.replace("_", " ")} • {b.startTime}–{b.endTime}
                    </p>
                  </div>
                  <StatusBadge status={b.dailyStatus} />
                </div>
                {b.status !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() =>
                      quickStatus(b.id, { status: "COMPLETED", dailyStatus: "COMPLETED" })
                    }
                    className="w-full min-h-[36px] veena-btn-primary text-xs font-semibold"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assigned Vehicles + Recent Notifications */}
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#102B50] inline-flex items-center gap-1.5">
            <Car className="h-4 w-4 text-[#1E5BB8]" /> Assigned Vehicles
          </span>
        </div>
        {instructor.vehicles.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No vehicle assigned.</p>
        ) : (
          instructor.vehicles.map((v) => (
            <div
              key={v.registrationNumber}
              className="rounded-xl bg-[#F0F5FC]/85 p-2.5 flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-semibold text-[#102B50]">{v.registrationNumber}</p>
                <p className="text-[11px] text-[#4E607A]">{v.makeModel}</p>
              </div>
              <StatusBadge status={v.status} />
            </div>
          ))
        )}
      </div>

      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#102B50] inline-flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-[#1E5BB8]" /> Notifications
            {unreadNotificationsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#1E5BB8] text-white text-[10px]">
                {unreadNotificationsCount}
              </span>
            )}
          </span>
          <Link href="/instructor/notifications" className="text-xs font-semibold text-[#1E5BB8]">
            View All →
          </Link>
        </div>
        {notifications.slice(0, 3).map((n) => (
          <div key={n.id} className="text-xs border-l-2 border-[#1E5BB8] pl-2.5">
            <p className="font-semibold text-[#102B50]">{n.title}</p>
            <p className="text-[11px] text-[#4E607A] line-clamp-2">{n.message}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
