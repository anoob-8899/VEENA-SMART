"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const SPLASH_STORAGE_KEY = "veena_startup_splash_played";
const VIDEO_SRC = "/videos/veena_logo_animation_3sec.mp4";
const FADE_DURATION_MS = 300;
const FALLBACK_TIMEOUT_MS = 4500;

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
 * Full-screen initial startup splash displaying the 3-second Veena logo animation
 * once per application startup, then fading out smoothly to reveal the app.
 */
export function InitialLoadingScreen() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dismissedRef = useRef(false);

  const alreadyPlayed = useSyncExternalStore(
    subscribeToSplashStorage,
    getSplashPlayedSnapshot,
    getSplashPlayedServerSnapshot
  );

  const [isFading, setIsFading] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;

    try {
      sessionStorage.setItem(SPLASH_STORAGE_KEY, "1");
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }

    setIsFading(true);
    window.setTimeout(() => {
      setIsDismissed(true);
    }, FADE_DURATION_MS);
  }, []);

  useEffect(() => {
    if (alreadyPlayed) {
      return;
    }

    const fallbackTimer = window.setTimeout(() => {
      dismiss();
    }, FALLBACK_TIMEOUT_MS);

    const video = videoRef.current;
    if (video) {
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          dismiss();
        });
      }
    }

    return () => {
      window.clearTimeout(fallbackTimer);
    };
  }, [alreadyPlayed, dismiss]);

  if (alreadyPlayed || isDismissed) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-[#FFFFFF] transition-opacity duration-300 ease-out ${
        isFading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <video
        ref={videoRef}
        src={VIDEO_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback"
        onEnded={dismiss}
        onError={dismiss}
        className="max-h-[85dvh] max-w-[90vw] w-auto h-auto object-contain border-0 outline-none shadow-none bg-transparent pointer-events-none select-none"
      />
    </div>
  );
}
