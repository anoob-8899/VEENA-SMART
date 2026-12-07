import type { SVGProps } from "react";

export function HTrackIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#E6F0FD" />
      <path
        d="M12 10V30M28 10V30M12 20H28"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10" r="2" fill="currentColor" />
      <circle cx="28" cy="30" r="2" fill="currentColor" />
    </svg>
  );
}

export function EightTrackIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#F0F5FC" />
      <circle
        cx="20"
        cy="14.5"
        r="5.2"
        stroke="currentColor"
        strokeWidth="2.8"
      />
      <circle
        cx="20"
        cy="25.5"
        r="5.2"
        stroke="currentColor"
        strokeWidth="2.8"
      />
    </svg>
  );
}

export function RoadTrackIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#E6F0FD" />
      <path
        d="M14 31L18 9M26 31L22 9"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M20 12V15.5M20 19.5V23M20 27V30"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
