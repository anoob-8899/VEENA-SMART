"use client";

import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Truck,
  UserRound,
} from "lucide-react";
import { getInitials } from "@/lib/portal/format";
import {
  getOptimizedAvatarUrl,
  type StudentVehiclePillCategory,
} from "@/lib/portal/student-profile-card";
import {
  CarOutlineIcon,
  MotorcycleOutlineIcon,
  ProfileCardDecorations,
} from "@/components/profile/ProfileCardDecorations";
import { ProfileContactActions } from "@/components/profile/ProfileContactActions";

export interface MiniProfileMetric {
  label: string;
  value: string;
  icon: ReactNode;
  isTextValue?: boolean;
  muted?: boolean;
}

export interface MiniProfileCardProps {
  fullName: string;
  avatarUrl?: string | null;
  designation: string;
  location?: string | null;
  status?: string | null;
  isVerified?: boolean;
  metrics: [MiniProfileMetric, MiniProfileMetric, MiniProfileMetric];
  categoryLabel: string;
  categories: StudentVehiclePillCategory[];
  emptyCategoryLabel?: string;
  contact: {
    phone?: string | null;
    roleLabel: "Student" | "Instructor";
  };
  profileHref?: string;
  onViewProfile?: () => void;
  viewProfileLabel?: string;
  topBadge?: ReactNode;
  footerSlot?: ReactNode;
  testId?: string;
  className?: string;
}

function getStatusPillMeta(status?: string | null): {
  label: string;
  dotClass: string;
  pillClass: string;
} | null {
  if (!status) return null;
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return {
        label: "Active",
        dotClass: "bg-[#22C55E]",
        pillClass:
          "bg-[#EAF9EE] text-[#157A3B] border-[#BBE7C9] shadow-[0_4px_12px_-4px_rgba(21,122,59,0.28)]",
      };
    case "APPROVED":
      return {
        label: "Approved",
        dotClass: "bg-[#1E5BB8]",
        pillClass:
          "bg-[#E6F0FD] text-[#102B50] border-[#BDD7FA] shadow-[0_4px_12px_-4px_rgba(30,91,184,0.22)]",
      };
    case "PENDING":
      return {
        label: "Pending",
        dotClass: "bg-[#C48A20]",
        pillClass:
          "bg-[#FEF6E6] text-[#8E6111] border-[#F4DB9E] shadow-[0_4px_12px_-4px_rgba(196,138,32,0.22)]",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        dotClass: "bg-[#1E5BB8]",
        pillClass:
          "bg-[#EDF4FE] text-[#102B50] border-[#C9DDFB] shadow-[0_4px_12px_-4px_rgba(30,91,184,0.18)]",
      };
    case "INACTIVE":
      return {
        label: "Inactive",
        dotClass: "bg-[#7C8CA3]",
        pillClass:
          "bg-[#F1F5F9] text-[#4E607A] border-[#CBD5E1] shadow-[0_4px_10px_-4px_rgba(16,43,80,0.14)]",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        dotClass: "bg-[#C84B47]",
        pillClass:
          "bg-[#FEEFEF] text-[#B83B37] border-[#F5C6C4] shadow-[0_4px_10px_-4px_rgba(200,75,71,0.20)]",
      };
    default:
      return {
        label: status.charAt(0).toUpperCase() + status.slice(1).toLowerCase(),
        dotClass: "bg-[#4E607A]",
        pillClass: "bg-[#F0F5FC] text-[#4E607A] border-[#D6E6FB]",
      };
  }
}

function CategoryPill({ category }: { category: StudentVehiclePillCategory }) {
  const label =
    category === "TWO_WHEELER"
      ? "Two Wheeler"
      : category === "FOUR_WHEELER"
        ? "Four Wheeler"
        : "Heavy Vehicle";

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-white border border-[#D4E3F8] shadow-[0_2px_8px_-4px_rgba(16,43,80,0.12)] px-3.5 py-1.5 text-[12.5px] @[760px]:text-[13px] font-medium text-[#102B50] leading-none">
      <span className="text-[#102B50] shrink-0 flex items-center justify-center">
        {category === "TWO_WHEELER" ? (
          <MotorcycleOutlineIcon className="h-[18px] w-[18px]" />
        ) : category === "FOUR_WHEELER" ? (
          <CarOutlineIcon className="h-[18px] w-[18px]" />
        ) : (
          <Truck className="h-4 w-4" />
        )}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

export function MiniProfileCard({
  fullName,
  avatarUrl,
  designation,
  location,
  status,
  isVerified = false,
  metrics,
  categoryLabel,
  categories,
  emptyCategoryLabel = "Not assigned",
  contact,
  profileHref,
  onViewProfile,
  viewProfileLabel = "View Profile",
  topBadge,
  footerSlot,
  testId,
  className = "",
}: MiniProfileCardProps) {
  const router = useRouter();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const optimizedAvatarUrl = getOptimizedAvatarUrl(avatarUrl);
  const showPhoto = Boolean(optimizedAvatarUrl && failedUrl !== optimizedAvatarUrl);
  const initials = getInitials(fullName);
  const statusMeta = getStatusPillMeta(status);
  const trimmedLocation = location?.trim() || null;
  const isNavigable = Boolean(profileHref || onViewProfile);

  function triggerProfileNavigation() {
    if (onViewProfile) {
      onViewProfile();
      return;
    }
    if (profileHref) {
      router.push(profileHref);
    }
  }

  function handleCardClick(e: MouseEvent<HTMLElement>) {
    if (!isNavigable) return;
    if (typeof window !== "undefined" && window.getSelection()?.toString()) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'a, button, input, select, textarea, label, [data-card-interactive="true"], [role="dialog"]'
      )
    ) {
      return;
    }
    triggerProfileNavigation();
  }

  function handleCardKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (!isNavigable) return;
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerProfileNavigation();
    }
  }

  return (
    <div className={`space-y-2.5 ${className}`} data-testid={testId}>
      <article
        onClick={handleCardClick}
        onKeyDown={handleCardKeyDown}
        tabIndex={isNavigable ? 0 : undefined}
        aria-label={isNavigable ? `${fullName} — ${designation}` : undefined}
        className={`@container relative rounded-[22px] bg-gradient-to-br from-[#FFFFFF] via-[#FFFFFF] to-[#F7FAFF] border border-[#D6E6FB] shadow-[0_14px_34px_-12px_rgba(16,43,80,0.10),0_4px_12px_-4px_rgba(30,91,184,0.08)] transition-[transform,box-shadow,border-color] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BB8] focus-visible:ring-offset-2 ${
          isNavigable
            ? "cursor-pointer hover:-translate-y-0.5 hover:border-[#B5D2FA] hover:shadow-[0_20px_42px_-12px_rgba(16,43,80,0.14),0_6px_16px_-4px_rgba(30,91,184,0.12)] active:scale-[0.995] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            : ""
        }`}
      >
        <ProfileCardDecorations />

        <div className="relative z-10 flex flex-col @[580px]:flex-row items-stretch">
          {/* Left Identity Section (~32% on tablet/desktop) */}
          <div className="flex flex-col items-center justify-center text-center px-5 pt-6 pb-4 @[580px]:w-[32%] @[580px]:min-w-[205px] @[580px]:px-5 @[580px]:py-5 @[760px]:px-6 @[760px]:py-6 shrink-0">
            {/* Large Circular Profile Photograph — Primary Visual Focal Point */}
            <div className="relative shrink-0">
              {statusMeta && (
                <span
                  data-testid="mini-profile-status-badge"
                  className={`absolute -top-0.5 -right-3 @[580px]:top-0.5 @[580px]:-right-3 z-20 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${statusMeta.pillClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                  <span>{statusMeta.label}</span>
                </span>
              )}

              <div
                data-testid="mini-profile-photo-frame"
                className="h-[108px] w-[108px] min-[360px]:h-[116px] min-[360px]:w-[116px] @[580px]:h-[112px] @[580px]:w-[112px] @[680px]:h-[132px] @[680px]:w-[132px] @[760px]:h-[156px] @[760px]:w-[156px] shrink-0 rounded-full p-[3px] bg-gradient-to-br from-[#2B7AE4] via-[#1E5BB8] to-[#134696] shadow-[0_12px_28px_-8px_rgba(16,43,80,0.24),0_4px_12px_-2px_rgba(30,91,184,0.18)]"
              >
                <div className="h-full w-full rounded-full p-[3px] bg-white">
                  <div className="h-full w-full rounded-full overflow-hidden bg-gradient-to-br from-[#E6F0FD] via-[#D4E6FC] to-[#BED8FA] flex items-center justify-center">
                    {showPhoto && optimizedAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={optimizedAvatarUrl}
                        alt={fullName}
                        loading="lazy"
                        decoding="async"
                        onError={() => setFailedUrl(optimizedAvatarUrl)}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <span
                        data-testid="mini-profile-initials"
                        aria-label={fullName}
                        className="text-2xl @[680px]:text-3xl @[820px]:text-[34px] font-bold tracking-tight text-[#102B50] select-none"
                      >
                        {initials}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Name + Optional Genuine Verification Badge */}
            <div className="mt-3.5 max-w-full space-y-0.5">
              <div className="inline-flex items-center justify-center gap-1.5 max-w-full">
                <h3
                  data-testid="mini-profile-name"
                  className="text-[18px] @[760px]:text-[20px] @[860px]:text-[21px] font-bold tracking-[-0.015em] text-[#102B50] leading-snug break-words"
                >
                  {fullName}
                </h3>
                {isVerified && (
                  <BadgeCheck
                    aria-label="Verified"
                    className="h-[18px] w-[18px] @[760px]:h-5 @[760px]:w-5 text-[#1E5BB8] fill-[#1E5BB8] stroke-white shrink-0"
                  />
                )}
              </div>

              <p className="text-[13px] @[760px]:text-[13.5px] font-medium text-[#4E607A] leading-snug">
                {designation}
              </p>

              {trimmedLocation && (
                <div className="pt-1 flex items-start justify-center gap-1 text-[#4E607A] max-w-[235px] mx-auto">
                  <MapPin
                    className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0 mt-[2px]"
                    aria-hidden="true"
                  />
                  <span className="text-[12px] @[760px]:text-[12.5px] font-medium leading-snug break-words line-clamp-2">
                    {trimmedLocation}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Subtle Vertical Divider (Desktop/Tablet only) */}
          <div
            className="hidden @[580px]:block w-px self-stretch my-6 bg-[#102B50]/[0.09] shrink-0"
            aria-hidden="true"
          />

          {/* Right Information Section (~68% on tablet/desktop) */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-3.5 @[760px]:gap-4 px-4 pb-5 pt-1 @[580px]:px-6 @[580px]:py-5 @[760px]:px-7 @[760px]:py-6">
            {topBadge && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5">
                {topBadge}
              </div>
            )}

            {/* Row 1 — Three Metrics */}
            <div className="space-y-3.5 @[760px]:space-y-4">
              <div className="grid grid-cols-3 divide-x divide-[#102B50]/[0.09] items-stretch">
                {metrics.map((metric, idx) => (
                  <div
                    key={`${metric.label}-${idx}`}
                    className={`min-w-0 flex flex-col @[580px]:flex-row items-center @[580px]:items-center text-center @[580px]:text-left gap-1.5 @[580px]:gap-2.5 @[760px]:gap-3 ${
                      idx === 0
                        ? "pr-2 @[580px]:pr-2.5 @[760px]:pr-3"
                        : idx === 1
                          ? "px-2 @[580px]:px-2.5 @[760px]:px-3"
                          : "pl-2 @[580px]:pl-2.5 @[760px]:pl-3"
                    }`}
                  >
                    <div className="h-8 w-8 @[580px]:h-9 @[580px]:w-9 @[760px]:h-10 @[760px]:w-10 rounded-xl bg-[#EDF4FE] border border-[#D4E5FC] text-[#1E5BB8] flex items-center justify-center shrink-0">
                      {metric.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] @[580px]:text-[11.5px] @[760px]:text-[12px] font-medium text-[#4E607A] leading-snug break-words">
                        {metric.label}
                      </p>
                      <p
                        className={`mt-0.5 font-bold tracking-tight leading-tight ${
                          metric.muted
                            ? "text-[13px] @[580px]:text-[14px] @[760px]:text-[15px] font-semibold text-[#4E607A]"
                            : metric.isTextValue
                              ? "text-[13px] @[580px]:text-[15px] @[760px]:text-[18px] text-[#102B50] break-words"
                              : "text-[20px] @[580px]:text-[22px] @[760px]:text-[26px] text-[#102B50] tabular-nums"
                        }`}
                      >
                        {metric.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Fine Horizontal Divider underneath metrics */}
              <div className="h-px w-full bg-[#102B50]/[0.08]" aria-hidden="true" />
            </div>

            {/* Row 2 — Course / Category Pills */}
            <div className="flex flex-wrap items-center gap-2 @[760px]:gap-2.5">
              <span className="inline-flex items-center rounded-full bg-[#E6F0FD] border border-[#CFE1FB] px-3.5 py-1.5 text-[12.5px] @[760px]:text-[13px] font-semibold text-[#102B50] leading-none">
                {categoryLabel}
              </span>
              {categories.length > 0 ? (
                categories.map((category) => (
                  <CategoryPill key={category} category={category} />
                ))
              ) : (
                <span className="inline-flex items-center rounded-full bg-[#F6F8FB] border border-[#102B50]/[0.08] px-3.5 py-1.5 text-[12.5px] font-medium text-[#4E607A] leading-none">
                  {emptyCategoryLabel}
                </span>
              )}
            </div>

            {/* Row 3 — Action Buttons */}
            <div className="grid grid-cols-2 @[580px]:flex @[580px]:flex-wrap @[580px]:items-center @[580px]:justify-end gap-2.5 @[760px]:gap-3 pt-1">
              <ProfileContactActions
                fullName={fullName}
                roleLabel={contact.roleLabel}
                phone={contact.phone}
                buttonClassName="w-full @[580px]:w-auto"
              />

              {profileHref ? (
                <Link
                  href={profileHref}
                  data-card-interactive="true"
                  data-testid="mini-profile-view-btn"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1E5BB8] hover:bg-[#154A9E] active:scale-[0.985] text-white text-[13px] @[760px]:text-[13.5px] font-semibold min-h-[44px] @[580px]:min-h-[42px] px-4 @[580px]:px-6 shadow-[0_8px_20px_-6px_rgba(30,91,184,0.46)] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BB8] focus-visible:ring-offset-2 motion-reduce:transition-none whitespace-nowrap"
                >
                  <UserRound className="h-4 w-4 shrink-0" />
                  <span>{viewProfileLabel}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              ) : onViewProfile ? (
                <button
                  type="button"
                  data-card-interactive="true"
                  data-testid="mini-profile-view-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewProfile();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1E5BB8] hover:bg-[#154A9E] active:scale-[0.985] text-white text-[13px] @[760px]:text-[13.5px] font-semibold min-h-[44px] @[580px]:min-h-[42px] px-4 @[580px]:px-6 shadow-[0_8px_20px_-6px_rgba(30,91,184,0.46)] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BB8] focus-visible:ring-offset-2 motion-reduce:transition-none whitespace-nowrap"
                >
                  <UserRound className="h-4 w-4 shrink-0" />
                  <span>{viewProfileLabel}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </article>

      {footerSlot && (
        <div data-card-interactive="true" className="relative z-10">
          {footerSlot}
        </div>
      )}
    </div>
  );
}

export function MiniProfileCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-5">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="@container rounded-[22px] bg-white border border-[#D6E6FB] shadow-[0_14px_34px_-12px_rgba(16,43,80,0.08)] p-5 @[580px]:p-6"
        >
          <div className="flex flex-col @[580px]:flex-row items-center @[580px]:items-stretch gap-5">
            <div className="flex flex-col items-center justify-center @[580px]:w-[32%] shrink-0 space-y-3">
              <div className="h-[116px] w-[116px] @[680px]:h-[132px] @[680px]:w-[132px] @[820px]:h-[156px] @[820px]:w-[156px] rounded-full veena-skeleton" />
              <div className="h-5 w-36 rounded-full veena-skeleton" />
              <div className="h-3.5 w-24 rounded-full veena-skeleton" />
            </div>

            <div className="hidden @[580px]:block w-px bg-[#102B50]/[0.07]" />

            <div className="flex-1 w-full flex flex-col justify-between gap-5">
              <div className="grid grid-cols-3 gap-3">
                <div className="h-12 rounded-xl veena-skeleton" />
                <div className="h-12 rounded-xl veena-skeleton" />
                <div className="h-12 rounded-xl veena-skeleton" />
              </div>
              <div className="flex gap-2">
                <div className="h-8 w-20 rounded-full veena-skeleton" />
                <div className="h-8 w-28 rounded-full veena-skeleton" />
                <div className="h-8 w-28 rounded-full veena-skeleton" />
              </div>
              <div className="grid grid-cols-2 @[580px]:flex @[580px]:justify-end gap-3">
                <div className="h-10 @[580px]:w-32 rounded-full veena-skeleton" />
                <div className="h-10 @[580px]:w-36 rounded-full veena-skeleton" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
