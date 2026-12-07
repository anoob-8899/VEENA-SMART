"use client";

import type { ReactNode } from "react";
import { Calendar, Layers, SquareCheck } from "lucide-react";
import {
  buildStudentProfileCardData,
  formatDrivingTestDate,
  type StudentProfileCardData,
} from "@/lib/portal/student-profile-card";
import {
  MiniProfileCard,
  type MiniProfileMetric,
} from "@/components/profile/MiniProfileCard";

export interface StudentMiniProfileCardProps {
  student: {
    id: string;
    status?: string | null;
    approvedAt?: string | null;
    address?: string | null;
    twoWheelerTestDate?: string | null;
    fourWheelerTestDate?: string | null;
    user: {
      fullName: string;
      phone?: string | null;
      avatarUrl?: string | null;
    };
    course?: {
      vehicleCategory?: string | null;
      hPracticeSessions?: number | null;
      roadPracticeSessions?: number | null;
    } | null;
    profileCard?: StudentProfileCardData;
  };
  profileHref?: string;
  onViewProfile?: () => void;
  viewProfileLabel?: string;
  topBadge?: ReactNode;
  footerSlot?: ReactNode;
  testId?: string;
  className?: string;
}

export function StudentMiniProfileCard({
  student,
  profileHref,
  onViewProfile,
  viewProfileLabel = "View Profile",
  topBadge,
  footerSlot,
  testId,
  className,
}: StudentMiniProfileCardProps) {
  const cardData =
    student.profileCard ??
    buildStudentProfileCardData({
      id: student.id,
      fullName: student.user.fullName,
      avatarUrl: student.user.avatarUrl,
      address: student.address,
      course: student.course,
      twoWheelerTestDate: student.twoWheelerTestDate,
      fourWheelerTestDate: student.fourWheelerTestDate,
    });

  const formattedTestDate = formatDrivingTestDate(cardData.drivingTestDate);
  const isVerified =
    Boolean(student.approvedAt) ||
    ["APPROVED", "ACTIVE", "COMPLETED"].includes(
      (student.status ?? "").toUpperCase()
    );

  const metrics: [MiniProfileMetric, MiniProfileMetric, MiniProfileMetric] = [
    {
      label: "Completed",
      value: String(cardData.completedClasses),
      icon: <SquareCheck className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
    },
    {
      label: "Remaining",
      value: String(cardData.remainingClasses),
      icon: <Layers className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
    },
    {
      label: "Test Date",
      value: formattedTestDate ?? "Not scheduled",
      icon: <Calendar className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
      isTextValue: true,
      muted: !formattedTestDate,
    },
  ];

  return (
    <MiniProfileCard
      fullName={cardData.fullName}
      avatarUrl={cardData.avatarUrl}
      designation="Student"
      location={cardData.location}
      status={student.status}
      isVerified={isVerified}
      metrics={metrics}
      categoryLabel="Course"
      categories={cardData.vehicleCategories}
      emptyCategoryLabel="Course pending"
      contact={{
        phone: student.user.phone,
        roleLabel: "Student",
      }}
      profileHref={profileHref}
      onViewProfile={onViewProfile}
      viewProfileLabel={viewProfileLabel}
      topBadge={topBadge}
      footerSlot={footerSlot}
      testId={testId}
      className={className}
    />
  );
}
