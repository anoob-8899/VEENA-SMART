"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, CalendarDays, Car, Users } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, ReconnectingPill, StaleDataNotice } from "@/components/ui/CommonStates";
import { PortalDashboardSkeleton } from "@/components/ui/DashboardSkeletons";
import { formatLastUpdated, useReliableQuery } from "@/lib/client-fetch";

interface InstructorDashboardData {
  instructor: {
    id: string;
    instructorCode: string;
    isAvailable: boolean;
    user: { fullName: string };
    vehicles: Array<{ registrationNumber: string; makeModel: string; status: string }>;
  };
  metrics: {
    totalAssignedStudents: number;
    todayAssignedStudents: number;
    todayTotalCount: number;
    completedTodayCount: number;
    upcomingSessionsCount: number;
  };
}

export function DesktopInstructorDashboard() {
  const {
    data,
    loading,
    isRefreshing,
    isReconnecting,
    retryAttempt,
    error,
    lastUpdatedAt,
    refetch,
  } = useReliableQuery<InstructorDashboardData>("/api/instructor/dashboard?scope=summary");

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
  const { instructor, metrics } = data;
  const completionPct =
    metrics.todayTotalCount > 0
      ? Math.round((metrics.completedTodayCount / metrics.todayTotalCount) * 100)
      : 0;

  return (
    <div className="space-y-6" data-testid="desktop-instructor-dashboard">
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
            className="px-4 py-2 veena-btn-primary !rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Open Daily Schedule
          </Link>
        </div>
      </div>

      {/* Balanced 2-Column KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          title="Today's Students"
          value={metrics.todayAssignedStudents}
          subtitle={`${metrics.upcomingSessionsCount} upcoming duties & sessions`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          title="Completed Today"
          value={metrics.completedTodayCount}
          subtitle={`/ ${metrics.todayTotalCount} scheduled today`}
          percentage={completionPct}
          icon={<CalendarCheck className="h-4 w-4" />}
          accent="light-blue"
        />
      </div>

      {/* Balanced Lower Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 veena-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#102B50]">Assigned Vehicles</h2>
            <Car className="h-4 w-4 text-[#1E5BB8]" />
          </div>
          {instructor.vehicles.length === 0 ? (
            <p className="text-xs text-[#4E607A]">No vehicle assigned yet.</p>
          ) : (
            <div className="space-y-2.5">
              {instructor.vehicles.map((v) => (
                <div
                  key={v.registrationNumber}
                  className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center">
                      <Car className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#102B50]">{v.registrationNumber}</p>
                      <p className="text-[11px] text-[#4E607A]">{v.makeModel}</p>
                    </div>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 veena-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#102B50]">Quick Workspace</h2>
          <p className="text-xs text-[#4E607A]">
            Open your daily schedule to manage duties, upcoming tests, and today&apos;s H ground queue.
          </p>
          <div className="space-y-2.5 pt-1">
            <Link
              href="/instructor/schedule"
              className="rounded-2xl bg-[#E6F0FD]/75 border border-[#1E5BB8]/15 p-3.5 flex items-center justify-between hover:bg-[#E6F0FD] transition"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white text-[#1E5BB8] flex items-center justify-center shadow-xs">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#102B50]">My Schedule</p>
                  <p className="text-[11px] text-[#4E607A]">
                    Today, Upcoming Test, H Queue &amp; Completed
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#1E5BB8]" />
            </Link>

            <Link
              href="/instructor/students"
              className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3.5 flex items-center justify-between hover:bg-white transition"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-white text-[#1E5BB8] flex items-center justify-center shadow-xs">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#102B50]">My Assigned Students</p>
                  <p className="text-[11px] text-[#4E607A]">
                    {metrics.totalAssignedStudents} assigned profiles &amp; skill progress
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#1E5BB8]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
