"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck, CalendarDays, Car, Users } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, ReconnectingPill, StaleDataNotice } from "@/components/ui/CommonStates";
import { PortalDashboardSkeleton } from "@/components/ui/DashboardSkeletons";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";
import { formatLastUpdated, useReliableQuery } from "@/lib/client-fetch";

interface InstructorDashboardData {
  instructor: {
    id: string;
    instructorCode: string;
    isAvailable: boolean;
    canEditProfile?: boolean;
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

export function MobileInstructorDashboard() {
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingAvail, setTogglingAvail] = useState(false);

  const load = () => refetch({ forceFresh: true });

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

  if (loading && !data) {
    return (
      <div className="space-y-3">
        {isReconnecting && <ReconnectingPill retryAttempt={retryAttempt} />}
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
        onRetry={() => void load()}
      />
    );
  }

  const lastUpdatedLabel = formatLastUpdated(lastUpdatedAt);
  const { instructor, metrics } = data;

  return (
    <div className="space-y-4" data-testid="mobile-instructor-dashboard">
      {isReconnecting && (
        <ReconnectingPill lastUpdatedLabel={lastUpdatedLabel} retryAttempt={retryAttempt} />
      )}
      {error && !isReconnecting && (
        <StaleDataNotice
          lastUpdatedLabel={lastUpdatedLabel}
          onRetry={() => void load()}
          isRefreshing={isRefreshing}
        />
      )}
      <MobilePageHeader
        title={`Welcome, ${instructor.user.fullName.split(" ")[0]}`}
        subtitle={`${instructor.instructorCode} • ${metrics.totalAssignedStudents} assigned students`}
        badge={<StatusBadge status={instructor.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />}
        action={
          <div className="flex items-center gap-2 w-full">
            <Link
              href="/instructor/schedule"
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
            >
              <CalendarDays className="h-4 w-4" />
              Open Schedule
            </Link>
            {instructor.canEditProfile !== false && (
              <button
                type="button"
                disabled={togglingAvail}
                onClick={toggleAvailability}
                className="min-h-[42px] px-3.5 veena-btn-secondary text-xs font-semibold"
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

      {/* Balanced 2-Card Summary */}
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
            <span className="text-xs text-[#4E607A]"> / {metrics.todayTotalCount}</span>
          </p>
          <p className="text-[11px] text-[#4E607A]">Daily duties</p>
        </div>
      </div>

      {/* Quick Navigation Shortcuts */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/instructor/schedule"
          className="veena-card veena-card-hover p-3.5 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">Daily Duties</p>
            <p className="text-[11px] text-[#4E607A] truncate">Schedule &amp; H Queue</p>
          </div>
          <ArrowRight className="h-4 w-4 text-[#1E5BB8] shrink-0" />
        </Link>
        <Link
          href="/instructor/students"
          className="veena-card veena-card-hover p-3.5 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#102B50]">My Students</p>
            <p className="text-[11px] text-[#4E607A] truncate">
              {metrics.totalAssignedStudents} assigned
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-[#1E5BB8] shrink-0" />
        </Link>
      </div>

      {/* Assigned Vehicles */}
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
    </div>
  );
}
