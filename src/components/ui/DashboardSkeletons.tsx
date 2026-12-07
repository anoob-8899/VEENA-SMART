"use client";

export function DesktopAdminOverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading Admin Overview">
      {/* Top Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-72 sm:w-96 rounded-xl veena-skeleton" />
          <div className="h-4 w-56 rounded-lg veena-skeleton" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-full veena-skeleton" />
          <div className="h-10 w-44 rounded-full veena-skeleton" />
        </div>
      </div>

      {/* Horizontal Pill Navigation Skeleton */}
      <div className="flex flex-wrap items-center gap-2">
        {[76, 80, 92, 74, 128, 84, 90, 72].map((w, i) => (
          <div key={i} className="h-8 rounded-full veena-skeleton" style={{ width: `${w}px` }} />
        ))}
      </div>

      {/* Operational KPI Strip (4 cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="veena-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-28 rounded-md veena-skeleton" />
              <div className="h-4 w-4 rounded-md veena-skeleton" />
            </div>
            <div className="h-8 w-20 rounded-lg veena-skeleton" />
            <div className="flex items-center gap-2">
              <div className="h-5 w-16 rounded-full veena-skeleton" />
              <div className="h-5 w-20 rounded-full veena-skeleton" />
            </div>
          </div>
        ))}
      </div>

      {/* Primary Hero Metric Cards (3 cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="veena-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-32 rounded-md veena-skeleton" />
              <div className="h-8 w-8 rounded-xl veena-skeleton" />
            </div>
            <div className="h-9 w-28 rounded-lg veena-skeleton" />
            <div className="h-3 w-44 rounded-md veena-skeleton" />
          </div>
        ))}
      </div>

      {/* Two-column operational panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 veena-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-5 w-44 rounded-lg veena-skeleton" />
            <div className="h-4 w-20 rounded-md veena-skeleton" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/50 border border-white/70"
              >
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 rounded-md veena-skeleton" />
                  <div className="h-3 w-56 rounded-md veena-skeleton" />
                </div>
                <div className="h-6 w-20 rounded-full veena-skeleton" />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 veena-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-5 w-40 rounded-lg veena-skeleton" />
            <div className="h-4 w-16 rounded-md veena-skeleton" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/50 border border-white/70"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-32 rounded-md veena-skeleton" />
                  <div className="h-3 w-44 rounded-md veena-skeleton" />
                </div>
                <div className="h-5 w-16 rounded-full veena-skeleton" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobileAdminOverviewSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading Admin Console">
      <div className="space-y-2">
        <div className="h-6 w-40 rounded-lg veena-skeleton" />
        <div className="h-3.5 w-56 rounded-md veena-skeleton" />
        <div className="flex gap-2 pt-1">
          <div className="h-10 flex-1 rounded-xl veena-skeleton" />
          <div className="h-10 w-24 rounded-xl veena-skeleton" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="veena-card p-3.5 space-y-2.5">
            <div className="h-3 w-20 rounded-md veena-skeleton" />
            <div className="h-7 w-16 rounded-lg veena-skeleton" />
            <div className="h-3 w-24 rounded-md veena-skeleton" />
          </div>
        ))}
      </div>

      <div className="veena-card p-4 space-y-3">
        <div className="h-4 w-36 rounded-md veena-skeleton" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-14 rounded-xl veena-skeleton" />
        ))}
      </div>
    </div>
  );
}

export function PortalDashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-60 rounded-xl veena-skeleton" />
          <div className="h-4 w-44 rounded-lg veena-skeleton" />
        </div>
        <div className="h-9 w-36 rounded-full veena-skeleton" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="veena-card p-4 space-y-3">
            <div className="h-3.5 w-24 rounded-md veena-skeleton" />
            <div className="h-7 w-16 rounded-lg veena-skeleton" />
            <div className="h-3 w-28 rounded-md veena-skeleton" />
          </div>
        ))}
      </div>
      <div className="veena-card p-5 space-y-3">
        <div className="h-5 w-40 rounded-lg veena-skeleton" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-12 rounded-xl veena-skeleton" />
        ))}
      </div>
    </div>
  );
}
