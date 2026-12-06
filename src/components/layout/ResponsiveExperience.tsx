"use client";

import type { ReactNode } from "react";
import { LoadingState } from "@/components/ui/CommonStates";
import { useIsMobileViewport } from "@/lib/viewport";

interface ResponsiveExperienceProps {
  renderDesktop: () => ReactNode;
  renderMobile: () => ReactNode;
  loadingLabel?: string;
}

/**
 * Cleanly separates mobile (< 768px) and tablet/laptop/desktop (>= 768px) UI trees.
 * Neither tree mounts on the opposite viewport, preventing mobile-only editing controls
 * from being exposed in the desktop DOM while eliminating SSR hydration mismatches.
 */
export function ResponsiveExperience({
  renderDesktop,
  renderMobile,
  loadingLabel = "Loading...",
}: ResponsiveExperienceProps) {
  const isMobile = useIsMobileViewport();

  if (isMobile === null) {
    return <LoadingState label={loadingLabel} />;
  }

  return <>{isMobile ? renderMobile() : renderDesktop()}</>;
}
