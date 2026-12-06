"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const SPLASH_STORAGE_KEY = "veena_startup_splash_played";
const LOGO_SRC = "/images/veena-loading-logo.webp";
const LOGO_WIDTH = 539;
const LOGO_HEIGHT = 455;

const FADE_START_MS = 2580;
const FADE_DURATION_MS = 420;
const REDUCED_FADE_START_MS = 400;
const REDUCED_FADE_DURATION_MS = 200;
const SAFETY_TIMEOUT_MS = 3200;
const REDUCED_SAFETY_TIMEOUT_MS = 800;

function subscribeToSplashStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSplashPlayedSnapshot() {
  try {
    return sessionStorage.getItem(SPLASH_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSplashPlayedServerSnapshot() {
  return false;
}

/**
 * Full-screen initial startup splash displaying the 3-second Veena logo
 * animation once per application startup, then fading out smoothly.
 */
export function InitialLoadingScreen() {
  const fadeStartTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const fadingStartedRef = useRef(false);
  const dismissedRef = useRef(false);
  const scrollLockedRef = useRef(false);
  const prevPaddingRightRef = useRef<string>("");

  const alreadyPlayed = useSyncExternalStore(
    subscribeToSplashStorage,
    getSplashPlayedSnapshot,
    getSplashPlayedServerSnapshot
  );

  const [isFading, setIsFading] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  const clearTimers = useCallback(() => {
    if (fadeStartTimerRef.current !== null) {
      window.clearTimeout(fadeStartTimerRef.current);
      fadeStartTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const unlockScroll = useCallback(() => {
    if (!scrollLockedRef.current) return;
    scrollLockedRef.current = false;
    document.documentElement.classList.remove("veena-splash-lock");
    document.body.style.paddingRight = prevPaddingRightRef.current;
  }, []);

  const finishDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    clearTimers();
    document.documentElement.setAttribute("data-veena-splash-done", "1");
    unlockScroll();
    setIsDismissed(true);
  }, [clearTimers, unlockScroll]);

  const startFadeOut = useCallback(
    (fadeDurationMs: number) => {
      if (fadingStartedRef.current) return;
      fadingStartedRef.current = true;

      try {
        sessionStorage.setItem(SPLASH_STORAGE_KEY, "1");
      } catch {
        // Ignore storage access errors in restricted browser contexts.
      }

      if (fadeDurationMs <= 0) {
        finishDismiss();
        return;
      }

      setIsFading(true);
      dismissTimerRef.current = window.setTimeout(() => {
        finishDismiss();
      }, fadeDurationMs);
    },
    [finishDismiss]
  );

  useEffect(() => {
    if (alreadyPlayed || isDismissed) {
      return;
    }

    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    prevPaddingRightRef.current = document.body.style.paddingRight;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.documentElement.classList.add("veena-splash-lock");
    scrollLockedRef.current = true;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const fadeStartMs = prefersReducedMotion ? REDUCED_FADE_START_MS : FADE_START_MS;
    const fadeDurationMs = prefersReducedMotion ? REDUCED_FADE_DURATION_MS : FADE_DURATION_MS;
    const safetyTimeoutMs = prefersReducedMotion
      ? REDUCED_SAFETY_TIMEOUT_MS
      : SAFETY_TIMEOUT_MS;

    fadeStartTimerRef.current = window.setTimeout(() => {
      startFadeOut(fadeDurationMs);
    }, fadeStartMs);

    safetyTimerRef.current = window.setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_STORAGE_KEY, "1");
      } catch {
        // Ignore storage access errors in restricted browser contexts.
      }
      finishDismiss();
    }, safetyTimeoutMs);

    return () => {
      clearTimers();
      unlockScroll();
    };
  }, [alreadyPlayed, clearTimers, finishDismiss, isDismissed, startFadeOut, unlockScroll]);

  if (alreadyPlayed || isDismissed) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={
        isFading
          ? "veena-splash-overlay veena-splash-overlay--fading"
          : "veena-splash-overlay"
      }
    >
      <Image
        src={LOGO_SRC}
        alt="Veena Driving School"
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        unoptimized
        preload
        decoding="sync"
        draggable={false}
        onError={() => startFadeOut(0)}
        className="veena-splash-logo"
      />
    </div>
  );
}
