"use client";

import type { ReactNode } from "react";
import { Briefcase, Car, Users } from "lucide-react";
import { deriveInstructorVehicleCategories } from "@/lib/portal/student-profile-card";
import {
  MiniProfileCard,
  type MiniProfileMetric,
} from "@/components/profile/MiniProfileCard";

export interface InstructorMiniProfileCardProps {
  instructor: {
    id: string;
    instructorCode: string;
    experienceYears: number;
    licenceNumber?: string | null;
    vehicleCategories: string[];
    isAvailable: boolean;
    isActive: boolean;
    location?: string | null;
    user: {
      fullName: string;
      phone?: string | null;
      avatarUrl?: string | null;
    };
    vehicles?: Array<{ id: string }>;
    _count?: {
      students?: number;
      vehicles?: number;
      bookings?: number;
    };
  };
  profileHref?: string;
  onViewProfile?: () => void;
  topBadge?: ReactNode;
  footerSlot?: ReactNode;
  testId?: string;
  className?: string;
}

export function InstructorMiniProfileCard({
  instructor,
  profileHref,
  onViewProfile,
  topBadge,
  footerSlot,
  testId,
  className,
}: InstructorMiniProfileCardProps) {
  const assignedStudentsCount = instructor._count?.students ?? 0;
  const assignedVehiclesCount =
    instructor._count?.vehicles ?? instructor.vehicles?.length ?? 0;
  const experienceText =
    instructor.experienceYears === 1
      ? "1 Yr"
      : `${Math.max(0, instructor.experienceYears)} Yrs`;

  const categories = deriveInstructorVehicleCategories(
    instructor.vehicleCategories
  );
  const isVerified = Boolean(instructor.isActive && instructor.licenceNumber);

  const metrics: [MiniProfileMetric, MiniProfileMetric, MiniProfileMetric] = [
    {
      label: "Assigned Students",
      value: String(assignedStudentsCount),
      icon: <Users className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
    },
    {
      label: "Assigned Vehicles",
      value: String(assignedVehiclesCount),
      icon: <Car className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
    },
    {
      label: "Experience",
      value: experienceText,
      icon: <Briefcase className="h-4 w-4 @[760px]:h-[18px] @[760px]:w-[18px]" />,
      isTextValue: true,
    },
  ];

  return (
    <MiniProfileCard
      fullName={instructor.user.fullName}
      avatarUrl={instructor.user.avatarUrl}
      designation="Driving Instructor"
      location={instructor.location}
      status={instructor.isActive ? "ACTIVE" : "INACTIVE"}
      isVerified={isVerified}
      metrics={metrics}
      categoryLabel="Categories"
      categories={categories}
      emptyCategoryLabel="No categories"
      contact={{
        phone: instructor.user.phone,
        roleLabel: "Instructor",
      }}
      profileHref={profileHref}
      onViewProfile={onViewProfile}
      viewProfileLabel="View Profile"
      topBadge={topBadge}
      footerSlot={footerSlot}
      testId={testId}
      className={className}
    />
  );
}
