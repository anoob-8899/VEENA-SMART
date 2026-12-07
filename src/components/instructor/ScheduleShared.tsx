"use client";

import {
  Bike,
  Briefcase,
  Car,
  ClipboardCheck,
  Compass,
  Flag,
  GraduationCap,
  Truck,
} from "lucide-react";
import type {
  InstructorActivityTypeValue,
  ScheduleTabKey,
} from "@/lib/portal/instructor-schedule";
import type { StudentVehiclePillCategory } from "@/lib/portal/student-profile-card";
import { getInitials } from "@/lib/portal/format";

export function ActivityIcon({
  activityType,
  className = "h-4 w-4",
}: {
  activityType: InstructorActivityTypeValue;
  className?: string;
}) {
  switch (activityType) {
    case "FOUR_WHEELER_ROAD_PRACTICE":
      return <Car className={className} />;
    case "TWO_WHEELER_ROAD_PRACTICE":
      return <Bike className={className} />;
    case "H_GROUND_PRACTICE":
      return <Compass className={className} />;
    case "H_TEST_ASSISTANCE":
      return <Flag className={className} />;
    case "TWO_WHEELER_GROUND_PRACTICE":
      return <Bike className={className} />;
    case "DRIVING_TEST_ASSISTANCE":
      return <ClipboardCheck className={className} />;
    case "STUDENT_TRAINING_SESSION":
      return <GraduationCap className={className} />;
    case "OTHER_DUTY":
    default:
      return <Briefcase className={className} />;
  }
}

export function VehicleCategoryBadge({
  category,
}: {
  category: StudentVehiclePillCategory;
}) {
  if (category === "TWO_WHEELER") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F0FD]/85 border border-[#1E5BB8]/20 text-[11px] font-semibold text-[#102B50]">
        <Bike className="h-3.5 w-3.5 text-[#1E5BB8]" />
        Two-Wheeler
      </span>
    );
  }
  if (category === "FOUR_WHEELER") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F0FD]/85 border border-[#1E5BB8]/20 text-[11px] font-semibold text-[#102B50]">
        <Car className="h-3.5 w-3.5 text-[#1E5BB8]" />
        Four-Wheeler
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F0FD]/85 border border-[#1E5BB8]/20 text-[11px] font-semibold text-[#102B50]">
      <Truck className="h-3.5 w-3.5 text-[#1E5BB8]" />
      Heavy
    </span>
  );
}

export function formatRemainingDaysLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function StudentAvatarThumb({
  fullName,
  avatarUrl,
  sizeClass = "h-11 w-11",
}: {
  fullName: string;
  avatarUrl?: string | null;
  sizeClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/20 flex items-center justify-center overflow-hidden shrink-0`}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={fullName}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-xs font-semibold text-[#102B50]">
          {getInitials(fullName)}
        </span>
      )}
    </div>
  );
}

const SCHEDULE_TAB_ITEMS: Array<{ key: ScheduleTabKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "upcoming_test", label: "Upcoming Test" },
  { key: "h_queue", label: "H Queue Today" },
  { key: "completed", label: "Completed" },
];

export function InstructorScheduleTabs({
  value,
  onChange,
  counts,
}: {
  value: ScheduleTabKey;
  onChange: (next: ScheduleTabKey) => void;
  counts?: {
    today: number;
    upcomingTests: number;
    hQueue: number;
    completed: number;
  };
}) {
  const countByKey: Record<ScheduleTabKey, number | undefined> = {
    today: counts?.today,
    upcoming_test: counts?.upcomingTests,
    h_queue: counts?.hQueue,
    completed: counts?.completed,
  };

  return (
    <div
      role="tablist"
      aria-label="Instructor Schedule Views"
      data-testid="instructor-schedule-tabs"
      className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#E6F0FD]/75 border border-white/90 shadow-[inset_0_1px_2px_rgba(16,43,80,0.05)]"
    >
      {SCHEDULE_TAB_ITEMS.map((item) => {
        const active = value === item.key;
        const count = countByKey[item.key];
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`schedule-tab-${item.key}`}
            onClick={() => onChange(item.key)}
            className={`min-h-[44px] px-1.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight ${
              active
                ? "bg-[#102B50] text-white shadow-[0_4px_12px_-2px_rgba(16,43,80,0.28)]"
                : "text-[#4E607A] hover:text-[#102B50] hover:bg-white/60"
            }`}
          >
            <span>{item.label}</span>
            {typeof count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-white/90 text-[#1E5BB8]"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ScheduleSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading schedule">
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-44 veena-skeleton" />
          <div className="h-6 w-20 rounded-full veena-skeleton" />
        </div>
        <div className="h-3 w-36 veena-skeleton" />
        <div className="h-3 w-52 veena-skeleton" />
      </div>
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-48 veena-skeleton" />
          <div className="h-6 w-20 rounded-full veena-skeleton" />
        </div>
        <div className="h-3 w-40 veena-skeleton" />
        <div className="h-3 w-44 veena-skeleton" />
      </div>
      <div className="veena-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-36 veena-skeleton" />
          <div className="h-6 w-20 rounded-full veena-skeleton" />
        </div>
        <div className="h-3 w-32 veena-skeleton" />
      </div>
    </div>
  );
}
