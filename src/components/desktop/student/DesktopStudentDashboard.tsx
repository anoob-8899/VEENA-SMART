"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  MapPin,
  Radio,
  UserCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, ReconnectingPill, StaleDataNotice } from "@/components/ui/CommonStates";
import { PortalDashboardSkeleton } from "@/components/ui/DashboardSkeletons";
import { StudentMiniProfileCard } from "@/components/profile/StudentMiniProfileCard";
import type { StudentProfileCardData } from "@/lib/portal/student-profile-card";
import { formatLastUpdated, useReliableQuery } from "@/lib/client-fetch";

interface StudentDashboardData {
  student: {
    id: string;
    studentCode: string;
    status: string;
    address?: string | null;
    twoWheelerTestDate?: string | null;
    fourWheelerTestDate?: string | null;
    registrationDate: string;
    approvedAt?: string | null;
    user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
    course?: {
      name: string;
      vehicleCategory?: string | null;
      feeAmount: number;
      hPracticeSessions: number;
      roadPracticeSessions: number;
    } | null;
    profileCard?: StudentProfileCardData;
    assignedInstructor?: {
      id: string;
      user: { fullName: string; phone: string };
      vehicles: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>;
    } | null;
    bookings: Array<{
      id: string;
      bookingCode: string;
      sessionType: string;
      scheduledDate: string;
      startTime: string;
      endTime: string;
      status: string;
      dailyStatus: string;
      dailyStatusUpdatedAt?: string | null;
      dailyStatusNote?: string | null;
      queuePosition?: number | null;
      practiceType?: { defaultDurationMinutes: number } | null;
      instructor: { user: { fullName: string } };
      vehicle?: { registrationNumber: string; makeModel: string; status: string } | null;
    }>;
    progressRecords: Array<{ score: number }>;
    payments: Array<{ amountPaid: number; isRefund: boolean; status: string }>;
    discounts: Array<{ discountAmount: number }>;
  };
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    linkUrl?: string | null;
    createdAt: string;
  }>;
  paymentConfig?: {
    defaultRegistrationFee: number;
    voucherMinThreshold: number;
    voucherDiscountAmount: number;
  };
}

export function DesktopStudentDashboard() {
  const {
    data,
    loading,
    isRefreshing,
    isReconnecting,
    retryAttempt,
    error,
    lastUpdatedAt,
    refetch,
  } = useReliableQuery<StudentDashboardData>("/api/student/dashboard?scope=summary");

  if (loading && !data) {
    return (
      <div className="space-y-4">
        {isReconnecting && (
          <div className="flex justify-end">
            <ReconnectingPill retryAttempt={retryAttempt} />
          </div>
        )}
        <PortalDashboardSkeleton />
      </div>
    );
  }
  if (!data) {
    return (
      <ErrorState
        message={error?.message ?? "We’re having trouble refreshing your data."}
        isAuthError={error?.isAuthError}
        requestId={error?.requestId}
        onRetry={() => void refetch({ forceFresh: true })}
      />
    );
  }

  const lastUpdatedLabel = formatLastUpdated(lastUpdatedAt);
  const { student, notifications, paymentConfig } = data;
  const isApproved = ["APPROVED", "ACTIVE", "COMPLETED"].includes(student.status);

  const upcoming = student.bookings.filter((b) =>
    ["CONFIRMED", "WAITING", "PENDING"].includes(b.status)
  );
  const completed = student.bookings.filter((b) => b.status === "COMPLETED");
  const pending = student.bookings.filter((b) => ["PENDING", "WAITING"].includes(b.status));
  const nextSession = upcoming[0];

  const todayIso = new Date().toISOString().slice(0, 10);
  const todaySession = student.bookings.find(
    (b) => b.scheduledDate.slice(0, 10) === todayIso && b.status !== "CANCELLED"
  );

  const avgProgress =
    student.progressRecords.length > 0
      ? Math.round(
          student.progressRecords.reduce((a, b) => a + b.score, 0) / student.progressRecords.length
        )
      : 0;

  const baseFee = student.course?.feeAmount ?? paymentConfig?.defaultRegistrationFee ?? 12500;
  const totalDiscount = student.discounts.reduce((s, d) => s + d.discountAmount, 0);
  const totalPayable = Math.max(0, baseFee - totalDiscount);
  const totalPaid = student.payments.reduce(
    (sum, p) => sum + (p.isRefund ? -p.amountPaid : p.amountPaid),
    0
  );
  const balance = Math.max(0, totalPayable - totalPaid);
  const paymentStatus =
    totalPayable > 0 && balance === 0 ? "PAID" : totalPaid > 0 ? "PARTIAL" : "PENDING";

  const assignedVehicle =
    nextSession?.vehicle ?? student.assignedInstructor?.vehicles?.[0] ?? null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      {isReconnecting && (
        <div className="flex justify-end">
          <ReconnectingPill lastUpdatedLabel={lastUpdatedLabel} retryAttempt={retryAttempt} />
        </div>
      )}
      {error && !isReconnecting && (
        <StaleDataNotice
          lastUpdatedLabel={lastUpdatedLabel}
          onRetry={() => void refetch({ forceFresh: true })}
          isRefreshing={isRefreshing}
        />
      )}
      {/* Welcome Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">
            Welcome, {student.user.fullName}
          </h1>
          <p className="text-sm text-[#4E607A] mt-0.5">
            Student ID: <span className="font-medium text-[#102B50]">{student.studentCode}</span> •{" "}
            {student.course?.name ?? "Course assignment pending"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/student/attendance"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 veena-btn-secondary text-xs font-semibold"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Attendance Card
          </Link>
          {isApproved && (
            <>
              <Link
                href="/student/bookings"
                className="px-4 py-2.5 veena-btn-primary text-xs font-semibold"
              >
                Book Session
              </Link>
              <Link
                href="/student/tracking"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 veena-btn-secondary text-xs font-semibold"
              >
                <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                Track Vehicle
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Self Mini Profile Preview */}
      <div className="max-w-[820px]">
        <StudentMiniProfileCard
          student={student}
          profileHref="/student/profile"
          testId="student-dashboard-mini-profile"
        />
      </div>

      {/* Pending / Restricted Notice */}
      {!isApproved && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 backdrop-blur-md p-5 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-[#C48A20] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[#102B50]">
              Registration & Approval Status: {student.status}
            </h2>
            <p className="text-xs text-[#4E607A] mt-1">
              Your registration is currently {student.status.toLowerCase()}. Session booking and vehicle
              tracking will unlock once the Veena Driving School office approves your account.
            </p>
          </div>
        </div>
      )}

      {/* Today's Daily Session Status Banner */}
      {isApproved && (
        <div className="veena-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#1E5BB8]/20">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[#102B50]">Today&apos;s Daily Session Status</h2>
                {todaySession ? (
                  <StatusBadge status={todaySession.dailyStatus} />
                ) : (
                  <span className="text-xs text-[#4E607A]">No session scheduled for today</span>
                )}
              </div>
              {todaySession ? (
                <p className="text-xs text-[#4E607A] mt-1">
                  {todaySession.bookingCode} • {todaySession.sessionType.replace("_", " ")} (
                  {todaySession.startTime} - {todaySession.endTime}) with{" "}
                  <span className="font-medium text-[#102B50]">
                    {todaySession.instructor.user.fullName}
                  </span>
                  {todaySession.dailyStatusNote ? ` — "${todaySession.dailyStatusNote}"` : ""}
                </p>
              ) : (
                <p className="text-xs text-[#4E607A] mt-1">
                  Book an H-practice or Road-practice slot to appear in today&apos;s instructor roster.
                </p>
              )}
            </div>
          </div>
          <Link
            href="/student/bookings"
            className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] shrink-0"
          >
            View live session updates →
          </Link>
        </div>
      )}

      {/* Key Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="veena-card veena-card-hover p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#4E607A]">
            <span>Course Progress</span>
            <CalendarCheck className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <p className="text-2xl font-light text-[#102B50]">{avgProgress}%</p>
          <div className="h-2 rounded-full bg-[#102B50]/[0.07] overflow-hidden">
            <div className="h-full bg-[#1E5BB8] rounded-full" style={{ width: `${avgProgress}%` }} />
          </div>
        </div>

        <div className="veena-card veena-card-hover p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4E607A]">
            <span>Practice Sessions</span>
            <CheckCircle2 className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <div className="flex items-baseline gap-3 pt-1">
            <div>
              <p className="text-2xl font-light text-[#102B50]">{completed.length}</p>
              <p className="text-[11px] text-[#4E607A]">Completed</p>
            </div>
            <div className="h-6 w-px bg-[#102B50]/10" />
            <div>
              <p className="text-2xl font-light text-[#C48A20]">{pending.length}</p>
              <p className="text-[11px] text-[#4E607A]">Pending / Queue</p>
            </div>
          </div>
        </div>

        <div className="veena-card veena-card-hover p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[#4E607A]">
            <span>Assigned Instructor</span>
            <UserCheck className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <p className="text-base font-semibold text-[#102B50] pt-1">
            {student.assignedInstructor?.user.fullName ?? "Pending Assignment"}
          </p>
          <Link
            href="/student/instructor"
            className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
          >
            View profile & reviews →
          </Link>
        </div>

        <div className="veena-card veena-card-hover p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[#4E607A]">
            <span>Assigned Vehicle</span>
            <Car className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <p className="text-base font-semibold text-[#102B50] pt-1">
            {assignedVehicle ? assignedVehicle.registrationNumber : "Assigned at session"}
          </p>
          <p className="text-[11px] text-[#4E607A] truncate">
            {assignedVehicle ? assignedVehicle.makeModel : "Not yet assigned"}
          </p>
          <Link
            href="/student/tracking"
            className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition inline-block"
          >
            Track vehicle →
          </Link>
        </div>

        <div className="veena-card veena-card-hover p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4E607A]">
            <span>Payment Status</span>
            <CreditCard className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-xl font-light text-[#102B50]">
              ₹{balance.toLocaleString("en-IN")}
            </p>
            <StatusBadge status={paymentStatus} />
          </div>
          <Link
            href="/student/payments"
            className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition inline-block"
          >
            Paid ₹{totalPaid.toLocaleString("en-IN")} • History →
          </Link>
        </div>
      </div>

      {/* Upcoming Practice Sessions + Recent Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 veena-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-[#102B50]">
              Upcoming Practice Sessions ({upcoming.length})
            </h2>
            <Link
              href="/student/bookings"
              className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
            >
              Manage all bookings →
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-[#4E607A]">No upcoming sessions booked yet.</p>
              {isApproved && (
                <Link
                  href="/student/bookings"
                  className="inline-flex px-4 py-2 veena-btn-primary text-xs font-semibold"
                >
                  Request a Practice Session
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {upcoming.slice(0, 3).map((b) => {
                const durationMins = b.practiceType?.defaultDurationMinutes ?? 45;
                const estWaitMins = b.queuePosition ? b.queuePosition * durationMins : null;
                return (
                  <div
                    key={b.id}
                    className="rounded-2xl bg-[#E6F0FD]/45 border border-[#1E5BB8]/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#102B50]">{b.bookingCode}</span>
                        <span className="text-sm font-semibold text-[#102B50]">
                          {b.sessionType.replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-xs text-[#4E607A] mt-1">
                        {new Date(b.scheduledDate).toLocaleDateString()} • {b.startTime} - {b.endTime} •{" "}
                        Instructor: {b.instructor.user.fullName}
                        {b.vehicle ? ` • ${b.vehicle.registrationNumber}` : ""}
                      </p>
                      {b.queuePosition && (
                        <p className="text-xs font-semibold text-[#9B6B16] mt-1 inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          H-Practice Queue #{b.queuePosition} • Est. wait ~{estWaitMins} mins (Estimate)
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={b.status} />
                      <StatusBadge status={b.dailyStatus} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 veena-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-medium text-[#102B50]">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#1E5BB8] text-white text-[11px] font-semibold">
                  {unreadCount} new
                </span>
              )}
            </div>
            <Link
              href="/student/notifications"
              className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
            >
              View all →
            </Link>
          </div>
          {notifications.length === 0 ? (
            <div className="py-8 text-center">
              <Bell className="h-7 w-7 text-[#7C8CA3] mx-auto mb-2" />
              <p className="text-xs text-[#4E607A]">No notifications yet.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  className={`text-xs border-l-2 pl-3 py-0.5 ${
                    n.isRead ? "border-[#102B50]/15 opacity-75" : "border-[#1E5BB8]"
                  }`}
                >
                  <p className="font-semibold text-[#102B50]">{n.title}</p>
                  <p className="text-[#4E607A] mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
