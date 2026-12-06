"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface HeroSlide {
  src: string;
  alt: string;
  objectPosition: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    src: "/images/welcome/hero-1.webp",
    alt: "Veena Driving School Maruti Suzuki Dzire training car",
    objectPosition: "52% 54%",
  },
  {
    src: "/images/welcome/hero-2.webp",
    alt: "Veena Driving School two-wheeler scooter and motorcycle fleet",
    objectPosition: "50% 56%",
  },
  {
    src: "/images/welcome/hero-3.webp",
    alt: "Veena Driving School heavy transport truck and passenger bus",
    objectPosition: "50% 55%",
  },
  {
    src: "/images/welcome/hero-4.webp",
    alt: "Veena Driving School heavy trailer commercial training vehicle",
    objectPosition: "62% 55%",
  },
];

const AUTO_ADVANCE_MS = 4000;

export function WelcomeClient() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotionPreference = () => setPrefersReducedMotion(media.matches);
    syncMotionPreference();
    media.addEventListener("change", syncMotionPreference);
    return () => media.removeEventListener("change", syncMotionPreference);
  }, []);

  const goToSlide = useCallback((index: number) => {
    const total = HERO_SLIDES.length;
    setActiveIndex(((index % total) + total) % total);
  }, []);

  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, prefersReducedMotion]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchEndXRef.current = null;
    setIsPaused(true);
  }

  function handleTouchMove(e: React.TouchEvent) {
    touchEndXRef.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd() {
    const startX = touchStartXRef.current;
    const endX = touchEndXRef.current;
    if (startX !== null && endX !== null) {
      const delta = startX - endX;
      if (Math.abs(delta) > 40) {
        goToSlide(delta > 0 ? activeIndex + 1 : activeIndex - 1);
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
    setIsPaused(false);
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--veena-bg)] text-[var(--veena-text)] flex flex-col md:items-center md:justify-center md:px-6 md:py-10">
      <div className="w-full flex-1 md:flex-initial md:max-w-5xl md:bg-[var(--veena-white)] md:rounded-[32px] md:border md:border-[var(--veena-border-subtle)] md:shadow-[0_16px_40px_-10px_rgba(16,43,80,0.10)] md:p-6 lg:p-8 flex flex-col md:grid md:grid-cols-12 md:gap-8 lg:gap-10 md:items-center">
        {/* Upper Hero Section (Mobile: ~57dvh edge-to-edge with 28px rounded bottom; Desktop: left visual column) */}
        <div
          className="relative w-full h-[56dvh] min-h-[330px] max-h-[540px] md:h-[460px] lg:h-[500px] md:col-span-7 rounded-b-[28px] md:rounded-[24px] overflow-hidden bg-[#F5A800] select-none touch-pan-y shadow-[0_8px_24px_-8px_rgba(16,43,80,0.14)]"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          role="region"
          aria-roledescription="carousel"
          aria-label="Veena Driving School fleet showcase"
        >
          {HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const shouldLoad = idx === 0 || isActive || idx === (activeIndex + 1) % HERO_SLIDES.length;
            return (
              <div
                key={slide.src}
                className={`absolute inset-0 ${
                  prefersReducedMotion
                    ? isActive
                      ? "opacity-100 z-10"
                      : "opacity-0 z-0 pointer-events-none"
                    : `transition-opacity duration-500 ease-out ${
                        isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                      }`
                }`}
                aria-hidden={!isActive}
              >
                {shouldLoad && (
                  <Image
                    src={slide.src}
                    alt={slide.alt}
                    fill
                    priority={idx === 0}
                    loading={idx === 0 ? "eager" : "lazy"}
                    sizes="(max-width: 767px) 100vw, 58vw"
                    className="object-cover"
                    style={{ objectPosition: slide.objectPosition }}
                  />
                )}
              </div>
            );
          })}

          {/* Subtle top scrim for indicator legibility */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-20 z-20 bg-gradient-to-b from-[#102B50]/28 to-transparent"
            aria-hidden="true"
          />

          {/* Top Pill Pagination Indicators */}
          <div
            className="absolute top-4 inset-x-0 z-30 flex items-center justify-center gap-2 px-4"
            role="tablist"
            aria-label="Choose welcome slide"
          >
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.src}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1} of ${HERO_SLIDES.length}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-2 rounded-full transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    isActive
                      ? "w-7 bg-[var(--veena-text)] shadow-xs"
                      : "w-2 bg-white/80 hover:bg-white"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Lower Welcome Content & Get Started CTA */}
        <div className="flex-1 md:col-span-5 w-full max-w-[440px] mx-auto px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] md:px-2 md:py-4 flex flex-col justify-between md:justify-center gap-6">
          <div className="space-y-4 text-center md:text-left">
            <div className="hidden md:flex items-center gap-3 pb-1">
              <div className="h-11 w-11 rounded-xl bg-[var(--veena-white)] border border-[var(--veena-border-subtle)] shadow-xs flex items-center justify-center p-1.5">
                <Image
                  src="/images/veena-logo.png"
                  alt="Veena Driving School Logo"
                  width={36}
                  height={36}
                  className="object-contain"
                />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--veena-text-secondary)]">
                Changanassery, Kerala
              </span>
            </div>

            <h1 className="text-[32px] sm:text-[36px] font-extrabold tracking-tight leading-[1.15] text-[var(--veena-text)]">
              <span className="block font-semibold text-[var(--veena-text)]">Welcome to</span>
              <span className="block text-[var(--veena-accent)] mt-0.5">
                Veena Driving School
              </span>
            </h1>

            <p className="text-[15px] leading-relaxed text-[var(--veena-text-secondary)] max-w-sm mx-auto md:mx-0">
              Your journey to safe and confident driving starts here.
            </p>
          </div>

          <div className="w-full pt-2">
            <Link
              href="/login"
              className="w-full h-[54px] rounded-[14px] bg-[var(--veena-accent)] hover:bg-[var(--veena-accent-hover)] active:scale-[0.99] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 shadow-[0_6px_18px_-4px_rgba(30,91,184,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--veena-accent)] no-underline"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
