"use client";

import { memo, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { CalendarCheck, Clock, MapPin, RotateCw, Truck, X } from "lucide-react";
import { getInitials } from "@/lib/portal/format";
import {
  formatDrivingTestDate,
  formatStatCount,
  getOptimizedAvatarUrl,
  type StudentProfileCardData,
  type StudentVehiclePillCategory,
} from "@/lib/portal/student-profile-card";
import { useIsMobileViewport } from "@/lib/viewport";

interface StudentProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: StudentProfileCardData | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function MotorcycleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="5.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="18.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5.5 16.5h4.2l2.6-4.2h4.2l2 4.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 11.2h4.1c.7 0 1.4.4 1.8 1l.6 1M14.2 8.2h2.4l1.1 2.1M11 8.5h2.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.2 10.6l1.8-.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CarFrontIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 11.5L6.8 6.8C7.2 5.7 8.2 5 9.4 5h5.2c1.2 0 2.2.7 2.6 1.8l1.8 4.7"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="3.5"
        y="11"
        width="17"
        height="6.2"
        rx="2"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <circle cx="7" cy="14" r="1.15" fill="currentColor" />
      <circle cx="17" cy="14" r="1.15" fill="currentColor" />
      <path
        d="M5.5 17.3v1.9M18.5 17.3v1.9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VehicleCategoryPill({
  category,
}: {
  category: StudentVehiclePillCategory;
}) {
  const label =
    category === "TWO_WHEELER"
      ? "Two Wheeler"
      : category === "FOUR_WHEELER"
        ? "Four Wheeler"
        : "Heavy Vehicle";

  return (
    <span className="inline-flex items-center justify-center gap-1.5 min-[360px]:gap-2 rounded-full bg-gradient-to-b from-[#F4F9FF] to-[#DDECFD] border border-[#BBD7FA]/85 shadow-[0_3px_10px_-3px_rgba(30,91,184,0.16),inset_0_1px_0_rgba(255,255,255,0.92)] px-2.5 py-1.5 min-[360px]:px-3.5 min-[360px]:py-2 text-[11.5px] min-[360px]:text-[12.5px] font-semibold text-[#102B50] leading-none">
      <span className="text-[#124596] shrink-0 flex items-center justify-center">
        {category === "TWO_WHEELER" ? (
          <MotorcycleIcon className="h-[18px] w-[18px]" />
        ) : category === "FOUR_WHEELER" ? (
          <CarFrontIcon className="h-[18px] w-[18px]" />
        ) : (
          <Truck className="h-4 w-4" />
        )}
      </span>
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
}

function StudentAvatar({
  fullName,
  avatarUrl,
}: {
  fullName: string;
  avatarUrl: string | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const optimizedUrl = getOptimizedAvatarUrl(avatarUrl);
  const showImage = Boolean(optimizedUrl && failedUrl !== optimizedUrl);
  const initials = getInitials(fullName);

  return (
    <div className="relative mx-auto w-[108px] h-[108px] min-[360px]:w-[138px] min-[360px]:h-[138px]">
      {/* Blue upper-right accent arc matching reference */}
      <svg
        viewBox="0 0 150 150"
        className="pointer-events-none absolute -inset-[5px] h-[calc(100%+10px)] w-[calc(100%+10px)] z-20"
        aria-hidden="true"
      >
        <path
          d="M 75 5 A 70 70 0 0 1 138.4 45.4"
          fill="none"
          stroke="#1A73E8"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>

      {/* Thick white circular frame with refined depth shadow */}
      <div className="relative z-10 h-full w-full rounded-full p-[5px] bg-white shadow-[0_14px_30px_-8px_rgba(16,43,80,0.24),0_4px_12px_-2px_rgba(30,91,184,0.14)] ring-1 ring-[#102B50]/[0.06]">
        <div className="h-full w-full rounded-full overflow-hidden bg-gradient-to-br from-[#E6F0FD] via-[#D4E6FC] to-[#BDD8FA] flex items-center justify-center">
          {showImage && optimizedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={optimizedUrl}
              alt={fullName}
              onError={() => setFailedUrl(optimizedUrl)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span
              className="text-3xl min-[360px]:text-4xl font-bold tracking-tight text-[#102B50] select-none"
              aria-label={fullName}
            >
              {initials}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ModalSkeletonBody() {
  return (
    <div className="px-4 min-[360px]:px-5 pb-6 pt-2 space-y-5 animate-pulse">
      <div className="mx-auto w-[124px] h-[124px] min-[360px]:w-[138px] min-[360px]:h-[138px] rounded-full bg-[#DCE9FA] border-4 border-white shadow-md" />
      <div className="space-y-2 flex flex-col items-center">
        <div className="h-6 w-44 rounded-full bg-[#DCE9FA]" />
        <div className="h-3.5 w-36 rounded-full bg-[#E8F1FC]" />
      </div>
      <div className="flex justify-center gap-2.5">
        <div className="h-9 w-28 rounded-full bg-[#E6F0FD]" />
        <div className="h-9 w-28 rounded-full bg-[#E6F0FD]" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-[18px] bg-[#E8F8EF]" />
        <div className="h-20 rounded-[18px] bg-[#E8F1FE]" />
      </div>
      <div className="space-y-2">
        <div className="flex justify-between">
          <div className="h-3.5 w-28 rounded-full bg-[#E8F1FC]" />
          <div className="h-3.5 w-10 rounded-full bg-[#DCE9FA]" />
        </div>
        <div className="h-2.5 w-full rounded-full bg-[#E3EAF4]" />
      </div>
      <div className="h-[74px] rounded-[20px] bg-[#E8F1FE]" />
    </div>
  );
}

function StudentProfileModalComponent({
  open,
  onClose,
  profile,
  loading = false,
  error = null,
  onRetry,
}: StudentProfileModalProps) {
  const isMobile = useIsMobileViewport();
  const uid = useId().replace(/:/g, "");
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [animateBar, setAnimateBar] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const renderedRef = useRef(false);

  // Close automatically if viewport grows to tablet/desktop (>= 768px)
  useEffect(() => {
    if (isMobile === false && open) {
      onClose();
    }
  }, [isMobile, open, onClose]);

  // Smooth enter/exit mount lifecycle respecting prefers-reduced-motion
  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (open && isMobile === true) {
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        renderedRef.current = true;
        setRendered(true);
        setVisible(false);
        setAnimateBar(false);
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
          setAnimateBar(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    if (!renderedRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      setVisible(false);
      setAnimateBar(false);
    });
    const timer = window.setTimeout(
      () => {
        renderedRef.current = false;
        setRendered(false);
      },
      isMobile !== true || reducedMotion ? 0 : 210
    );
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open, isMobile]);

  // Lock background scroll and bind Escape key while modal is mounted
  useEffect(() => {
    if (!rendered) return;

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [rendered, onClose]);

  if (typeof document === "undefined" || isMobile !== true || !rendered) {
    return null;
  }

  const formattedSingleTestDate = formatDrivingTestDate(
    profile?.drivingTestDate
  );
  const testDateEntries =
    profile?.drivingTestDates && profile.drivingTestDates.length > 0
      ? profile.drivingTestDates
          .map((entry) => ({
            category: entry.category,
            formatted: formatDrivingTestDate(entry.date),
          }))
          .filter(
            (e): e is { category: "TWO_WHEELER" | "FOUR_WHEELER" | undefined; formatted: string } =>
              e.formatted !== null
          )
      : [];

  const progressWidth =
    profile && (animateBar || visible) ? `${profile.completionPercentage}%` : "0%";

  const waveBgId = `veena-wave-bg-${uid}`;
  const waveMidId = `veena-wave-mid-${uid}`;
  const waveDeepId = `veena-wave-deep-${uid}`;
  const waveTopRightId = `veena-wave-tr-${uid}`;
  const mintAccentId = `veena-mint-${uid}`;
  const blueAccentId = `veena-blue-${uid}`;
  const testCardWaveId = `veena-test-wave-${uid}`;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 md:hidden overflow-y-auto overscroll-contain transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        visible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={
        profile ? `${profile.fullName} student profile` : "Student profile"
      }
      data-testid="student-profile-modal"
    >
      {/* Subtle blurred backdrop + outside-tap dismissal */}
      <div
        className="fixed inset-0 bg-[#102B50]/42 backdrop-blur-[8px] -webkit-backdrop-blur-[8px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Scrollable safe-area centered frame */}
      <div
        className="relative z-10 min-h-full flex items-center justify-center px-2.5 min-[360px]:px-4 pt-[max(12px,env(safe-area-inset-top))] min-[360px]:pt-[max(16px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] min-[360px]:pb-[max(16px,env(safe-area-inset-bottom))]"
        onClick={onClose}
      >
        {/* Outer Profile Card */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full max-w-[392px] rounded-[30px] bg-gradient-to-b from-[#FFFFFF] via-[#FBFDFF] to-[#F6F9FE] border border-white/95 ring-1 ring-[#102B50]/[0.07] shadow-[0_24px_60px_-14px_rgba(16,43,80,0.28),0_8px_24px_-6px_rgba(30,91,184,0.14)] overflow-hidden transition-[transform,opacity] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            visible
              ? "opacity-100 scale-100 translate-y-0"
              : "opacity-0 scale-[0.94] translate-y-2"
          }`}
          data-testid="student-profile-card"
        >
          {/* Curved Blue Wave Header Background */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[182px] min-[360px]:h-[228px] overflow-hidden"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 400 230"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              <defs>
                <linearGradient id={waveTopRightId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#DCEBFF" stopOpacity="0.92" />
                  <stop offset="65%" stopColor="#9BC7FA" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#69A7F5" stopOpacity="0.92" />
                </linearGradient>
                <linearGradient id={waveDeepId} x1="0%" y1="75%" x2="100%" y2="15%">
                  <stop offset="0%" stopColor="#67A9F7" stopOpacity="0.95" />
                  <stop offset="48%" stopColor="#286DD1" stopOpacity="0.96" />
                  <stop offset="100%" stopColor="#124291" stopOpacity="0.98" />
                </linearGradient>
                <linearGradient id={waveMidId} x1="0%" y1="45%" x2="100%" y2="55%">
                  <stop offset="0%" stopColor="#93C4FA" stopOpacity="0.72" />
                  <stop offset="52%" stopColor="#3B82DE" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#1A58B5" stopOpacity="0.78" />
                </linearGradient>
                <linearGradient id={waveBgId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#C4DFFE" stopOpacity="0.62" />
                  <stop offset="65%" stopColor="#E9F2FE" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Soft top-right sky wave behind close button & right shoulder of portrait */}
              <path
                d="M 210 0 L 400 0 L 400 105 C 335 128 282 110 245 70 C 222 45 215 18 210 0 Z"
                fill={`url(#${waveTopRightId})`}
              />

              {/* Primary sweeping deep Veena blue wave */}
              <path
                d="M 0 112 C 62 72 132 76 198 104 C 266 132 332 108 400 42 L 400 146 C 324 166 254 198 168 188 C 92 179 42 186 0 208 Z"
                fill={`url(#${waveDeepId})`}
              />

              {/* Secondary translucent mid-blue ribbon for layered depth */}
              <path
                d="M 0 124 C 72 90 144 106 212 132 C 282 158 346 138 400 94 L 400 170 C 332 198 256 208 176 192 C 98 176 46 190 0 218 Z"
                fill={`url(#${waveMidId})`}
              />

              {/* Lower soft pale blue fade into white body */}
              <path
                d="M 0 184 C 78 148 164 164 244 168 C 316 172 362 146 400 120 L 400 230 L 0 230 Z"
                fill={`url(#${waveBgId})`}
              />
            </svg>
          </div>

          {/* Header Bar: Original Veena Logo (Top-Left) & Circular Close Button (Top-Right) */}
          <div className="relative z-20 flex items-start justify-between px-3.5 min-[360px]:px-5 pt-3.5 min-[360px]:pt-4">
            <div className="rounded-xl bg-white/95 p-1">
              <Image
                src="/images/veena-logo.png"
                alt="Veena Driving School Logo"
                width={256}
                height={263}
                className="h-10 min-[360px]:h-12 w-auto object-contain select-none"
              />
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close student profile"
              data-testid="student-profile-modal-close"
              className="h-9 w-9 min-[360px]:h-10 min-[360px]:w-10 rounded-full bg-white/95 text-[#102B50] border border-white shadow-[0_6px_18px_rgba(16,43,80,0.18)] flex items-center justify-center active:scale-95 transition"
            >
              <X className="h-4 w-4 min-[360px]:h-4.5 min-[360px]:w-4.5 stroke-[2.25]" />
            </button>
          </div>

          {/* Body Content */}
          {loading ? (
            <div className="relative z-10">
              <ModalSkeletonBody />
            </div>
          ) : error ? (
            <div className="relative z-10 px-5 pb-7 pt-10 text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center">
                <RotateCw className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-[#102B50]">
                  Unable to Load Profile
                </p>
                <p className="text-xs text-[#4E607A]">{error}</p>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-5 py-2.5 rounded-xl bg-[#1E5BB8] text-white text-xs font-semibold shadow-sm active:scale-95 transition"
                >
                  Try Again
                </button>
              )}
            </div>
          ) : profile ? (
            <div className="relative z-10 px-3 min-[360px]:px-4 min-[400px]:px-5 pb-4 min-[360px]:pb-6 pt-0.5 min-[360px]:pt-1 space-y-3 min-[360px]:space-y-4">
              {/* Centered Student Portrait */}
              <StudentAvatar
                fullName={profile.fullName}
                avatarUrl={profile.avatarUrl}
              />

              {/* Student Name & Location */}
              <div className="text-center space-y-1 min-[360px]:space-y-1.5 pt-0.5 px-1">
                <h2
                  className="text-[20px] min-[360px]:text-[25px] font-bold tracking-[-0.02em] text-[#102B50] leading-tight break-words"
                  data-testid="student-profile-name"
                >
                  {profile.fullName}
                </h2>
                <div className="flex items-start justify-center gap-1.5 text-[#4E607A]">
                  <MapPin
                    className="h-3.5 w-3.5 shrink-0 mt-[2px] text-[#4E607A]"
                    aria-hidden="true"
                  />
                  <p
                    className="text-[12px] min-[360px]:text-[13px] font-medium leading-snug break-words line-clamp-2 max-w-[290px]"
                    data-testid="student-profile-location"
                  >
                    {profile.location || "Location not provided"}
                  </p>
                </div>
              </div>

              {/* Vehicle Category Pills */}
              {profile.vehicleCategories.length > 0 && (
                <div
                  className="flex flex-wrap items-center justify-center gap-1.5 min-[360px]:gap-2.5 pt-0.5"
                  data-testid="student-profile-categories"
                >
                  {profile.vehicleCategories.map((cat) => (
                    <VehicleCategoryPill key={cat} category={cat} />
                  ))}
                </div>
              )}

              {/* Class Statistics Cards */}
              <div className="grid grid-cols-2 gap-2 min-[360px]:gap-2.5 min-[400px]:gap-3 pt-0.5">
                {/* Classes Completed */}
                <div
                  className="relative overflow-hidden rounded-[16px] min-[360px]:rounded-[18px] bg-gradient-to-br from-[#F3FCF7] via-[#EAF9F1] to-[#DCF6E8] border border-[#BEEAD2]/85 px-2.5 py-2.5 min-[360px]:px-3 min-[360px]:py-3 min-[400px]:px-3.5 min-[400px]:py-3.5 shadow-[0_6px_18px_-8px_rgba(21,153,80,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]"
                  data-testid="student-profile-completed-card"
                >
                  <svg
                    viewBox="0 0 180 60"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 w-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id={mintAccentId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#B8ECCD" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#92DFB4" stopOpacity="0.45" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 0 54 C 52 50 112 22 180 12 L 180 60 L 0 60 Z"
                      fill={`url(#${mintAccentId})`}
                    />
                  </svg>

                  <div className="relative z-10 flex items-center justify-between gap-1 min-[360px]:gap-1.5 min-[400px]:gap-2">
                    <div className="flex items-center gap-1 min-[360px]:gap-1.5 min-[400px]:gap-2 min-w-0">
                      <span className="text-[#149A4F] shrink-0 flex items-center justify-center">
                        <CalendarCheck className="h-[16px] w-[16px] min-[360px]:h-[19px] min-[360px]:w-[19px] min-[400px]:h-[22px] min-[400px]:w-[22px]" />
                      </span>
                      <div className="text-[10px] min-[360px]:text-[11px] min-[400px]:text-[11.5px] font-medium text-[#375145] leading-tight">
                        <span className="block whitespace-nowrap">Classes</span>
                        <span className="block whitespace-nowrap">Completed</span>
                      </div>
                    </div>
                    <span
                      className="text-[19px] min-[360px]:text-[22px] min-[400px]:text-[26px] font-bold tracking-tight text-[#12994E] tabular-nums leading-none shrink-0"
                      data-testid="student-profile-completed-count"
                    >
                      {formatStatCount(profile.completedClasses)}
                    </span>
                  </div>
                </div>

                {/* Classes Remaining */}
                <div
                  className="relative overflow-hidden rounded-[16px] min-[360px]:rounded-[18px] bg-gradient-to-br from-[#F4F8FF] via-[#EBF3FE] to-[#DCEBFE] border border-[#BED8FA]/85 px-2.5 py-2.5 min-[360px]:px-3 min-[360px]:py-3 min-[400px]:px-3.5 min-[400px]:py-3.5 shadow-[0_6px_18px_-8px_rgba(30,91,184,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]"
                  data-testid="student-profile-remaining-card"
                >
                  <svg
                    viewBox="0 0 180 60"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 w-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id={blueAccentId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#B8D6FA" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#94C0F7" stopOpacity="0.48" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 0 54 C 52 50 112 22 180 12 L 180 60 L 0 60 Z"
                      fill={`url(#${blueAccentId})`}
                    />
                  </svg>

                  <div className="relative z-10 flex items-center justify-between gap-1 min-[360px]:gap-1.5 min-[400px]:gap-2">
                    <div className="flex items-center gap-1 min-[360px]:gap-1.5 min-[400px]:gap-2 min-w-0">
                      <span className="text-[#165EC9] shrink-0 flex items-center justify-center">
                        <Clock className="h-[16px] w-[16px] min-[360px]:h-[19px] min-[360px]:w-[19px] min-[400px]:h-[22px] min-[400px]:w-[22px]" />
                      </span>
                      <div className="text-[10px] min-[360px]:text-[11px] min-[400px]:text-[11.5px] font-medium text-[#374B66] leading-tight">
                        <span className="block whitespace-nowrap">Classes</span>
                        <span className="block whitespace-nowrap">Remaining</span>
                      </div>
                    </div>
                    <span
                      className="text-[19px] min-[360px]:text-[22px] min-[400px]:text-[26px] font-bold tracking-tight text-[#0D59C4] tabular-nums leading-none shrink-0"
                      data-testid="student-profile-remaining-count"
                    >
                      {formatStatCount(profile.remainingClasses)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Training Progress Bar */}
              <div className="space-y-2 pt-0.5" data-testid="student-profile-progress">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] min-[360px]:text-[13px] font-medium text-[#4E607A]">
                    Training Progress
                  </span>
                  <span
                    className="text-[13.5px] min-[360px]:text-[14px] font-bold text-[#1453B8] tabular-nums"
                    data-testid="student-profile-progress-percent"
                  >
                    {profile.completionPercentage}%
                  </span>
                </div>
                <div
                  className="h-[10px] w-full rounded-full bg-[#E3EAF4] overflow-hidden shadow-[inset_0_1px_2px_rgba(16,43,80,0.09)]"
                  role="progressbar"
                  aria-valuenow={profile.completionPercentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Training Progress"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2D82F0] via-[#1E5BB8] to-[#114294] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                    style={{ width: progressWidth }}
                  />
                </div>
              </div>

              {/* Driving Test Date Card */}
              <div
                className="relative overflow-hidden rounded-[18px] min-[360px]:rounded-[20px] bg-gradient-to-r from-[#F4F8FF] via-[#ECF4FF] to-[#DFEEFF] border border-[#C6DFFA]/85 px-3 py-2.5 min-[360px]:px-4 min-[360px]:py-3.5 shadow-[0_8px_22px_-8px_rgba(30,91,184,0.18),inset_0_1px_0_rgba(255,255,255,0.92)]"
                data-testid="student-profile-test-date-card"
              >
                {/* Decorative curved wave + subtle tilted calendar illustration on right */}
                <svg
                  viewBox="0 0 360 96"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={testCardWaveId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#CCE2FD" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#9BC5FA" stopOpacity="0.52" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 90 96 C 175 88 260 52 360 12 L 360 96 Z"
                    fill={`url(#${testCardWaveId})`}
                  />
                </svg>

                <svg
                  viewBox="0 0 88 80"
                  className="pointer-events-none absolute -right-2 -bottom-2 h-[72px] w-[80px] opacity-35"
                  aria-hidden="true"
                >
                  <g transform="rotate(-12 44 40)">
                    <rect
                      x="12"
                      y="16"
                      width="64"
                      height="52"
                      rx="9"
                      fill="#DCEBFF"
                      stroke="#98BDF0"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M 12 28 H 76"
                      stroke="#98BDF0"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M 26 10 V 20 M 44 10 V 20 M 62 10 V 20"
                      stroke="#7EAEEB"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 28 28 V 68 M 44 28 V 68 M 60 28 V 68 M 12 41 H 76 M 12 54 H 76"
                      stroke="#B3D0F7"
                      strokeWidth="1.2"
                    />
                  </g>
                </svg>

                <div className="relative z-10 flex items-center gap-2.5 min-[360px]:gap-3.5">
                  <div className="h-9 w-9 min-[360px]:h-11 min-[360px]:w-11 rounded-[12px] min-[360px]:rounded-[14px] bg-gradient-to-b from-[#DCEBFF] to-[#CAE0FC] border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] flex items-center justify-center shrink-0">
                    <CalendarCheck className="h-4.5 w-4.5 min-[360px]:h-5 min-[360px]:w-5 text-[#1453B8]" />
                  </div>

                  <div className="w-px h-8 min-[360px]:h-9 bg-[#1E5BB8]/20 shrink-0" />

                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] min-[360px]:text-[12px] font-medium text-[#4E607A]">
                      Driving Test Date
                    </p>

                    {testDateEntries.length > 0 ? (
                      <div className="mt-1 space-y-1">
                        {testDateEntries.map((entry, idx) => (
                          <div
                            key={`${entry.category ?? "test"}-${idx}`}
                            className="flex items-center gap-1.5 text-[#102B50]"
                          >
                            {entry.category === "TWO_WHEELER" && (
                              <MotorcycleIcon className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                            )}
                            {entry.category === "FOUR_WHEELER" && (
                              <CarFrontIcon className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                            )}
                            <span className="text-[15px] min-[360px]:text-[16px] font-bold tracking-[-0.01em] truncate">
                              {entry.formatted}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : formattedSingleTestDate ? (
                      <p
                        className="mt-0.5 text-[16px] min-[360px]:text-[20px] font-bold tracking-[-0.015em] text-[#102B50] leading-snug"
                        data-testid="student-profile-test-date-value"
                      >
                        {formattedSingleTestDate}
                      </p>
                    ) : (
                      <p
                        className="mt-0.5 text-[15px] min-[360px]:text-[16px] font-semibold text-[#4E607A] leading-snug"
                        data-testid="student-profile-test-date-value"
                      >
                        Not scheduled
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}

export const StudentProfileModal = memo(StudentProfileModalComponent);
