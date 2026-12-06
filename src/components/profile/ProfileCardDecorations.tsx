"use client";

import { useId } from "react";

export function MotorcycleOutlineIcon({
  className = "h-[18px] w-[18px]",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="5.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.5 16.5h4.2l2.6-4.2h4.2l2 4.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 11.2h4.1c.7 0 1.4.4 1.8 1l.6 1M14.2 8.2h2.4l1.1 2.1M11 8.5h2.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.2 10.6l1.8-.3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CarOutlineIcon({
  className = "h-[18px] w-[18px]",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4.5 12.2l1.8-4.4C6.8 6.7 7.8 6 9 6h5.8c1.1 0 2.1.6 2.6 1.6l1.9 4.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="3"
        y="11.5"
        width="18"
        height="5.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="7" cy="17.2" r="2.1" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="17.2" r="2.1" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

/**
 * Lightweight layered SVG decorative blue corner curves matching the approved Veena reference.
 * Positioned strictly behind card content with pointer-events disabled.
 */
export function ProfileCardDecorations() {
  const uid = useId().replace(/:/g, "");
  const tlDeep = `veena-card-tl-deep-${uid}`;
  const tlMid = `veena-card-tl-mid-${uid}`;
  const tlSoft = `veena-card-tl-soft-${uid}`;
  const brSoft = `veena-card-br-soft-${uid}`;
  const brMid = `veena-card-br-mid-${uid}`;

  return (
    <div
      className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Top-Left Layered Sweeping Veena Blue Curves */}
      <svg
        viewBox="0 0 380 260"
        preserveAspectRatio="none"
        className="absolute -top-1 -left-1 h-[155px] w-[220px] @[580px]:h-[210px] @[580px]:w-[290px] @[820px]:h-[235px] @[820px]:w-[320px]"
      >
        <defs>
          <linearGradient id={tlSoft} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#94C3FA" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#CFE4FE" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={tlMid} x1="0%" y1="0%" x2="95%" y2="85%">
            <stop offset="0%" stopColor="#2673E5" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#5CA2F7" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#D6E8FE" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id={tlDeep} x1="0%" y1="0%" x2="90%" y2="80%">
            <stop offset="0%" stopColor="#1250B5" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#1E5BB8" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#4F96F4" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Outer soft translucent blue wash */}
        <path
          d="M 0 0 L 295 0 C 232 24 184 56 146 112 C 110 165 62 212 0 245 Z"
          fill={`url(#${tlSoft})`}
        />

        {/* Mid sweeping ribbon */}
        <path
          d="M 0 0 L 245 0 C 175 18 128 52 94 102 C 62 150 38 192 0 220 Z"
          fill={`url(#${tlMid})`}
        />

        {/* Inner deep Veena blue corner curve */}
        <path
          d="M 0 0 L 185 0 C 128 16 90 48 64 92 C 40 132 24 166 0 192 Z"
          fill={`url(#${tlDeep})`}
        />

        {/* Subtle crisp highlight arc */}
        <path
          d="M 4 148 C 44 106 86 58 172 18"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.35"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* Bottom-Right Subtle Layered Sky-Blue Curves */}
      <svg
        viewBox="0 0 640 130"
        preserveAspectRatio="none"
        className="absolute bottom-0 right-0 h-[64px] w-[82%] @[580px]:h-[84px] @[580px]:w-[78%] @[820px]:h-[94px] @[820px]:w-[76%]"
      >
        <defs>
          <linearGradient id={brSoft} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E6F0FD" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#CCE2FD" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#9BC5FA" stopOpacity="0.62" />
          </linearGradient>
          <linearGradient id={brMid} x1="15%" y1="100%" x2="100%" y2="15%">
            <stop offset="0%" stopColor="#DCEBFE" stopOpacity="0.25" />
            <stop offset="55%" stopColor="#B8D7FC" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#7EB4F8" stopOpacity="0.52" />
          </linearGradient>
        </defs>

        <path
          d="M 20 130 C 120 122 185 78 278 88 C 368 98 465 36 640 18 L 640 130 Z"
          fill={`url(#${brSoft})`}
        />
        <path
          d="M 140 130 C 240 118 320 96 418 102 C 505 108 575 68 640 46 L 640 130 Z"
          fill={`url(#${brMid})`}
        />
      </svg>
    </div>
  );
}
