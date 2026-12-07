"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  CalendarCheck,
  Car,
  Clock,
  CreditCard,
  Plus,
  RefreshCw,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, ReconnectingPill, StaleDataNotice } from "@/components/ui/CommonStates";
import { DesktopAdminOverviewSkeleton } from "@/components/ui/DashboardSkeletons";
import { formatLastUpdated, useReliableQuery } from "@/lib/client-fetch";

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
    totalCompletedSessions: number;
    waitingHPracticeStudents: number;
    pendingPaymentsCount: number;
    outstandingPaymentsAmount: number;
    outstandingStudentsCount: number;
    totalRevenue: number;
    unreadNotificationsCount: number;
    hPracticeCapacity: number;
  };
  instructorAvailability: Array<{
    id: string;
    instructorCode: string;
    fullName: string;
    isAvailable: boolean;
    vehicleCategories: string[];
    todaySessionsCount: number;
  }>;
  recentRegistrations: Array<{
    id: string;
    studentCode: string;
    status: string;
    registrationDate: string;
    user: { fullName: string; email: string };
    course?: { name: string } | null;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor: { fullName: string; role: string };
  }>;
  recentNotifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    linkUrl?: string | null;
    createdAt: string;
  }>;
  upcomingSessions: Array<{
    id: string;
    bookingCode: string;
    sessionType: string;
    startTime: string;
    endTime: string;
    status: string;
    dailyStatus: string;
    queuePosition?: number | null;
    student: { user: { fullName: string } };
    instructor: { user: { fullName: string } };
    vehicle?: { registrationNumber: string } | null;
  }>;
  degradedSections?: string[];
  generatedAt?: string;
}

const PILL_TABS = [
  { label: "Overview", href: "/admin" },
  { label: "Students", href: "/admin/students" },
  { label: "Instructors", href: "/admin/instructors" },
  { label: "Vehicles", href: "/admin/vehicles" },
  { label: "Sessions & H-Queue", href: "/admin/bookings" },
  { label: "Payments", href: "/admin/payments" },
  { label: "Attendance", href: "/admin/attendance" },
  { label: "Reports", href: "/admin/reports" },
];

export function DesktopAdminOverview() {
  const {
    data,
    loading,
    isRefreshing,
    isReconnecting,
    retryAttempt,
    error,
    lastUpdatedAt,
    refetch,
  } = useReliableQuery<OverviewResponse>("/api/admin/overview");

  const handleRefresh = () => {
    void refetch({ forceFresh: true });
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        {isReconnecting && (
          <div className="flex justify-end">
            <ReconnectingPill retryAttempt={retryAttempt} />
          </div>
        )}
        <DesktopAdminOverviewSkeleton />
      </div>
    );
  }

  if (!data) {
    return (
      <ErrorState
        message={error?.message ?? "We’re having trouble refreshing your data."}
        isAuthError={error?.isAuthError}
        requestId={error?.requestId}
        onRetry={handleRefresh}
      />
    );
  }

  const lastUpdatedLabel = formatLastUpdated(lastUpdatedAt);
  const s = data.stats;
  const activeRatio = s.totalStudents > 0 ? Math.round((s.activeStudents / s.totalStudents) * 100) : 0;
  const sessionTotal = s.todayScheduledSessions + s.todayCompletedSessions;
  const completedRatio = sessionTotal > 0 ? Math.round((s.todayCompletedSessions / sessionTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      {error && !isReconnecting && (
        <StaleDataNotice
          lastUpdatedLabel={lastUpdatedLabel}
          onRetry={handleRefresh}
          isRefreshing={isRefreshing}
        />
      )}
      {data.degradedSections && data.degradedSections.length > 0 && !error && (
        <StaleDataNotice
          lastUpdatedLabel={lastUpdatedLabel}
          onRetry={handleRefresh}
          isRefreshing={isRefreshing}
        />
      )}
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-light text-[#102B50] tracking-tight">
            Managing Veena Operations & Training
          </h1>
          <p className="text-sm text-[#4E607A] mt-0.5">
            Changanassery Driving School Console • Live operational summary
            {lastUpdatedLabel ? ` • Updated ${lastUpdatedLabel}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isReconnecting && (
            <ReconnectingPill lastUpdatedLabel={lastUpdatedLabel} retryAttempt={retryAttempt} />
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="h-10 w-10 rounded-full veena-btn-secondary flex items-center justify-center text-[#102B50] hover:text-[#1E5BB8] disabled:opacity-50"
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/admin/settings"
            prefetch={false}
            className="h-10 w-10 rounded-full veena-btn-secondary flex items-center justify-center text-[#102B50] hover:text-[#1E5BB8]"
            title="Console Settings"
          >
            <Settings className="h-4 w-4" />
          </Link>
          <Link
            href="/admin/bookings"
            prefetch={false}
            className="inline-flex items-center gap-2 px-5 py-2.5 veena-btn-primary !rounded-full text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Session Booking
          </Link>
        </div>
      </div>

      {/* Horizontal Pill Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {PILL_TABS.map((tab, idx) => (
          <Link
            key={tab.href}
            href={tab.href}
            prefetch={false}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              idx === 0
                ? "bg-[#1E5BB8] text-white shadow-xs"
                : "veena-btn-secondary text-[#4E607A] hover:text-[#102B50]"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/admin/students" prefetch={false} className="veena-card veena-card-hover p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E607A]">Student Pipeline</span>
            <Users className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-light text-[#102B50]">{s.totalStudents}</span>
            <span className="text-[11px] text-[#4E607A]">registered</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-[#9B6B16] font-semibold">
              {s.pendingApprovals} pending
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] font-semibold">
              {s.approvedStudents} approved
            </span>
          </div>
        </Link>

        <Link href="/admin/vehicles" prefetch={false} className="veena-card veena-card-hover p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E607A]">Fleet Assignment</span>
            <Car className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-light text-[#102B50]">{s.assignedVehicles}</span>
            <span className="text-[11px] text-[#4E607A]">/ {s.totalVehicles} assigned</span>
          </div>
          <p className="text-[11px] text-[#4E607A]">
            {s.availableVehicles} available for dispatch
          </p>
        </Link>

        <Link href="/admin/instructors" prefetch={false} className="veena-card veena-card-hover p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E607A]">Instructor Availability</span>
            <UserCheck className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-light text-[#102B50]">{s.availableInstructors}</span>
            <span className="text-[11px] text-[#4E607A]">/ {s.totalInstructors} available</span>
          </div>
          <p className="text-[11px] text-[#4E607A]">
            Active instructors ready for sessions
          </p>
        </Link>

        <Link href="/admin/payments" className="veena-card veena-card-hover p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4E607A]">Outstanding Payments</span>
            <CreditCard className="h-4 w-4 text-[#C48A20]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-light text-[#102B50] whitespace-nowrap">
              INR {s.outstandingPaymentsAmount.toLocaleString("en-IN")}
            </span>
          </div>
          <p className="text-[11px] text-[#4E607A]">
            {s.outstandingStudentsCount} students • {s.pendingPaymentsCount} partial/pending
          </p>
        </Link>
      </div>

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left/Center 8 Cols */}
        <div className="xl:col-span-8 space-y-5">
          {/* Top Row: 2 Segmented KPI Cards + 1 Featured Action Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Active Students"
              value={s.activeStudents}
              subtitle={`/ ${s.totalStudents} total`}
              percentage={activeRatio}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              title="Today's Sessions"
              value={s.todayCompletedSessions}
              subtitle={`/ ${sessionTotal} scheduled (${s.totalCompletedSessions} all-time)`}
              percentage={completedRatio}
              icon={<CalendarCheck className="h-4 w-4" />}
              accent="light-blue"
            />
            <div className="veena-panel veena-card-hover p-5 flex flex-col justify-between gap-4 bg-gradient-to-br from-white/80 to-[#E6F0FD]/50">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
                    H-Practice Track
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9B6B16] bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/80">
                    <Clock className="h-3 w-3" />
                    {s.waitingHPracticeStudents} waiting
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-[#102B50] mt-1.5">
                  Capacity: {s.hPracticeCapacity} Active Slot
                </h3>
                <p className="text-xs text-[#4E607A] mt-1">
                  {s.pendingApprovals} pending student approvals waiting for review.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Link
                  href="/admin/students?status=PENDING"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 veena-btn-primary !rounded-full text-xs font-semibold"
                >
                  Review Approvals ({s.pendingApprovals})
                </Link>
                <Link
                  href="/admin/bookings?sessionType=H_PRACTICE"
                  className="inline-flex items-center justify-center gap-2 px-4 py-1.5 veena-btn-secondary !rounded-full text-xs font-semibold"
                >
                  Open H-Practice Queue ({s.waitingHPracticeStudents})
                </Link>
              </div>
            </div>
          </div>

          {/* Operational Overview Card */}
          <div className="veena-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <h2 className="text-base font-medium text-[#102B50]">Operational Overview</h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#4E607A]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1E5BB8]" />
                    Revenue: INR {s.totalRevenue.toLocaleString("en-IN")}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C48A20]" />
                    Outstanding: INR {s.outstandingPaymentsAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
              <Link
                href="/admin/payments"
                className="px-3.5 py-1.5 veena-btn-secondary !rounded-full text-xs font-semibold"
              >
                View Financial Ledger
              </Link>
            </div>

            {/* Upcoming Training Sessions Table */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
                  Upcoming Training Sessions
                </h3>
                <Link href="/admin/bookings" className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition">
                  Manage Schedule →
                </Link>
              </div>

              {data.upcomingSessions.length === 0 ? (
                <p className="text-sm text-[#4E607A] py-6 text-center bg-[#F0F5FC]/80 rounded-2xl border border-white/80">
                  No upcoming training sessions scheduled.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#102B50]/[0.06] text-[#4E607A]">
                        <th className="py-2.5 pr-3 font-semibold">Code</th>
                        <th className="py-2.5 pr-3 font-semibold">Student</th>
                        <th className="py-2.5 pr-3 font-semibold">Type</th>
                        <th className="py-2.5 pr-3 font-semibold">Time</th>
                        <th className="py-2.5 pr-3 font-semibold">Vehicle</th>
                        <th className="py-2.5 pr-3 font-semibold">Booking</th>
                        <th className="py-2.5 font-semibold">Daily Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#102B50]/[0.06]">
                      {data.upcomingSessions.map((b) => (
                        <tr key={b.id} className="hover:bg-white/50 transition">
                          <td className="py-3 pr-3 font-semibold text-[#102B50]">{b.bookingCode}</td>
                          <td className="py-3 pr-3 text-[#102B50]">{b.student.user.fullName}</td>
                          <td className="py-3 pr-3 text-[#4E607A]">{b.sessionType.replace("_", " ")}</td>
                          <td className="py-3 pr-3 text-[#4E607A]">
                            {b.startTime} - {b.endTime}
                          </td>
                          <td className="py-3 pr-3 text-[#4E607A]">
                            {b.vehicle?.registrationNumber ?? "Unassigned"}
                          </td>
                          <td className="py-3 pr-3">
                            <StatusBadge status={b.status} />
                          </td>
                          <td className="py-3">
                            <StatusBadge status={b.dailyStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Instructor Availability Roster */}
          <div className="veena-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-medium text-[#102B50]">Instructor Availability</h2>
                <p className="text-xs text-[#4E607A]">
                  {s.availableInstructors} of {s.totalInstructors} active instructors currently available
                </p>
              </div>
              <Link
                href="/admin/instructors"
                className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
              >
                Manage Instructors →
              </Link>
            </div>

            {data.instructorAvailability.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No active instructors configured.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.instructorAvailability.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F0F5FC]/80 border border-white/80"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#102B50] truncate">{inst.fullName}</p>
                      <p className="text-[11px] text-[#4E607A] truncate">
                        {inst.instructorCode} • {inst.todaySessionsCount} sessions today
                      </p>
                    </div>
                    <StatusBadge status={inst.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: Quick-Access Stacked Cards */}
        <div className="xl:col-span-4 space-y-4">
          {/* Recent Notifications Card */}
          <div className="veena-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#102B50]">Notifications</h3>
                {s.unreadNotificationsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[10px] font-semibold">
                    {s.unreadNotificationsCount} unread
                  </span>
                )}
              </div>
              <Link href="/admin/notifications" className="text-[#1E5BB8] hover:text-[#102B50] transition">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.recentNotifications.length === 0 ? (
                <p className="text-xs text-[#4E607A]">No recent notifications.</p>
              ) : (
                data.recentNotifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.linkUrl ?? "/admin/notifications"}
                    className={`flex items-start gap-2.5 p-2.5 rounded-2xl bg-[#F0F5FC]/80 border transition hover:bg-white/90 ${
                      n.isRead ? "border-white/80 opacity-80" : "border-[#1E5BB8]/30"
                    }`}
                  >
                    <div className="h-7 w-7 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0 mt-0.5">
                      <Bell className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#102B50] truncate">{n.title}</p>
                      <p className="text-[11px] text-[#4E607A] line-clamp-2">{n.message}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Recent Registrations Card */}
          <div className="veena-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#102B50]">Recent Registrations</h3>
              <Link href="/admin/students" className="text-[#1E5BB8] hover:text-[#102B50] transition">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.recentRegistrations.length === 0 ? (
                <p className="text-xs text-[#4E607A]">No recent registrations.</p>
              ) : (
                data.recentRegistrations.map((stu) => (
                  <Link
                    key={stu.id}
                    href={`/admin/students/${stu.id}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F0F5FC]/80 border border-white/80 hover:bg-white/90 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#102B50] truncate">{stu.user.fullName}</p>
                      <p className="text-[11px] text-[#4E607A] truncate">
                        {stu.studentCode} • {stu.course?.name ?? "No course"}
                      </p>
                    </div>
                    <StatusBadge status={stu.status} />
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Recent Activities Card */}
          <div className="veena-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#102B50]">Recent Activities</h3>
              <Link href="/admin/reports" className="text-[#1E5BB8] hover:text-[#102B50] transition">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.recentActivities.length === 0 ? (
                <p className="text-xs text-[#4E607A]">No recent audit logs.</p>
              ) : (
                data.recentActivities.map((log) => (
                  <div key={log.id} className="text-xs border-l-2 border-[#1E5BB8] pl-3 py-0.5">
                    <p className="font-semibold text-[#102B50]">{log.action.replace(/_/g, " ")}</p>
                    <p className="text-[11px] text-[#4E607A]">
                      {log.actor.fullName} • {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <Link
            href="/admin/payments"
            className="veena-card veena-card-hover p-4 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#102B50]">Payments & Receipts</p>
                <p className="text-[11px] text-[#4E607A]">{s.pendingPaymentsCount} pending balances</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-[#7C8CA3]" />
          </Link>
        </div>
      </div>
    </div>
  );
}
