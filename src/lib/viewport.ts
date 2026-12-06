"use client";

import { useSyncExternalStore } from "react";

export const MOBILE_MAX_WIDTH_PX = 767;
export const MOBILE_MEDIA_QUERY = `(max-width: ${MOBILE_MAX_WIDTH_PX}px)`;

function subscribeViewport(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getViewportSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function getServerSnapshot(): boolean | null {
  return null;
}

/**
 * Returns `true` strictly for mobile viewports (< 768px / below `md`),
 * `false` for tablet/laptop/desktop (>= 768px), and `null` during SSR/pre-hydration.
 */
export function useIsMobileViewport(): boolean | null {
  return useSyncExternalStore(subscribeViewport, getViewportSnapshot, getServerSnapshot);
}
