"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Car,
  Clock,
  CreditCard,
  Plus,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

interface OverviewResponse {
  stats: {
    totalStudents: number;
    pendingApprovals: number;
    approvedStudents: number;
    activeStudents: number;
    totalInstructors: number;
    availableInstructors: number;
    totalVehicles: number;
    availableVehicles: number;
    assignedVehicles: number;
    todayScheduledSessions: number;
    todayCompletedSessions: number;
    waitingHPracticeStudents: number;
    outstandingPaymentsAmount: number;
    outstandingStudentsCount: number;
    totalRevenue: number;
  };
  recentRegistrations: Array<{
    id: string;
    studentCode: string;
    status: string;
    user: { fullName: string };
    course?: { name: string } | null;
  }>;
  upcomingSessions: Array<{
    id: string;
    bookingCode: string;
    sessionType: string;
    startTime: string;
    endTime: string;
    dailyStatus: string;
    student: { user: { fullName: string } };
    instructor: { user: { fullName: string } };
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor: { fullName: string; role: string };
  }>;
}

const QUICK_MODULES = [
  { label: "Students", href: "/admin/students" },
  { label: "Instructors", href: "/admin/instructors" },
  { label: "Vehicles", href: "/admin/vehicles" },
  { label: "Sessions", href: "/admin/bookings" },
  { label: "Attendance", href: "/admin/attendance" },
  { label: "Payments", href: "/admin/payments" },
  { label: "Reviews", href: "/admin/reviews" },
  { label: "Reports", href: "/admin/reports" },
  { label: "Settings", href: "/admin/settings" },
];

export function MobileAdminOverview() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview");
      if (!res.ok) throw new Error("Failed to load admin overview.");
      setData((await res.json()) as OverviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load admin overview.");
        return (await res.json()) as OverviewResponse;
      })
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
  }, []);

  if (loading) return <LoadingState label="Loading Veena Admin Console..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const s = data.stats;

  return (
    <div className="space-y-4" data-testid="mobile-admin-overview">
      <MobilePageHeader
        title="Admin Console"
        subtitle="Changanassery Operations • Mobile Control"
        action={
          <div className="flex items-center gap-2 w-full">
            <Link
              href="/admin/bookings"
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              New Booking
            </Link>
            <Link
              href="/admin/settings"
              aria-label="Admin Settings"
              className="min-h-[40px] px-3.5 inline-flex items-center justify-center veena-btn-secondary text-xs font-semibold gap-1.5"
            >
              <Settings className="h-4 w-4 text-[#1E5BB8]" />
              Settings
            </Link>
          </div>
        }
      />

      {/* Horizontal Module Shortcuts */}
      <div className="flex items-center gap-2 overflow-x-auto veena-mobile-scroll-tabs pb-1">
        {QUICK_MODULES.map((m) => (
          <Link
            key={m.href}
            href={m.href}
            className="px-3.5 py-2 rounded-full bg-white/85 border border-white text-xs font-semibold text-[#102B50] whitespace-nowrap shrink-0 shadow-xs"
          >
            {m.label}
          </Link>
        ))}
      </div>

      {/* 2x2 Operational KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <Link href="/admin/students" className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Students</span>
            <Users className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">{s.totalStudents}</p>
          <p className="text-[11px] font-semibold text-[#9B6B16]">
            {s.pendingApprovals} pending
          </p>
        </Link>

        <Link href="/admin/bookings" className="veena-card p-3.5 space-y-1 bg-[#E6F0FD]/45">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Today Sessions</span>
            <CalendarCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">
            {s.todayCompletedSessions}
            <span className="text-xs text-[#4E607A]">
              /{s.todayScheduledSessions + s.todayCompletedSessions}
            </span>
          </p>
          <p className="text-[11px] text-[#4E607A] inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-[#C48A20]" />
            {s.waitingHPracticeStudents} H-queue
          </p>
        </Link>

        <Link href="/admin/vehicles" className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Fleet</span>
            <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">
            {s.assignedVehicles}
            <span className="text-xs text-[#4E607A]">/{s.totalVehicles}</span>
          </p>
          <p className="text-[11px] text-[#4E607A]">{s.availableVehicles} available</p>
        </Link>

        <Link href="/admin/payments" className="veena-card p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4E607A]">
            <span>Outstanding</span>
            <CreditCard className="h-3.5 w-3.5 text-[#C48A20]" />
          </div>
          <p className="text-lg font-semibold text-[#102B50]">
            ₹{s.outstandingPaymentsAmount.toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-[#4E607A]">{s.outstandingStudentsCount} students</p>
        </Link>
      </div>

      {/* Instructor Availability */}
      <Link href="/admin/instructors" className="veena-card p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center">
            <UserCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#102B50]">Instructors Available</p>
            <p className="text-[11px] text-[#4E607A]">
              {s.availableInstructors} of {s.totalInstructors} ready
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#1E5BB8]">Manage →</span>
      </Link>

      {/* Upcoming Sessions */}
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#102B50]">Upcoming Sessions</h2>
          <Link href="/admin/bookings" className="text-xs font-semibold text-[#1E5BB8]">
            Roster →
          </Link>
        </div>
        {data.upcomingSessions.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No upcoming sessions.</p>
        ) : (
          data.upcomingSessions.slice(0, 4).map((b) => (
            <div
              key={b.id}
              className="rounded-xl bg-[#F0F5FC]/85 p-2.5 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#102B50] truncate">{b.student.user.fullName}</p>
                <p className="text-[11px] text-[#4E607A]">
                  {b.sessionType.replace("_", " ")} • {b.startTime}–{b.endTime}
                </p>
              </div>
              <StatusBadge status={b.dailyStatus} />
            </div>
          ))
        )}
      </div>

      {/* Recent Registrations */}
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#102B50]">Recent Students</h2>
          <Link href="/admin/students" className="text-xs font-semibold text-[#1E5BB8]">
            Directory →
          </Link>
        </div>
        {data.recentRegistrations.slice(0, 4).map((r) => (
          <Link
            key={r.id}
            href={`/admin/students/${r.id}`}
            className="rounded-xl bg-white/80 p-2.5 flex items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#102B50] truncate">{r.user.fullName}</p>
              <p className="text-[11px] text-[#4E607A]">{r.studentCode}</p>
            </div>
            <StatusBadge status={r.status} />
          </Link>
        ))}
      </div>
    </div>
  );
}
