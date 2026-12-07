"use client";

export function AttendanceCardSkeleton() {
  return (
    <div
      className="rounded-[24px] bg-white border border-[#D6E6FB] shadow-[0_14px_34px_-12px_rgba(16,43,80,0.10)] overflow-hidden"
      data-testid="attendance-card-skeleton"
    >
      <div className="p-5 sm:p-6 space-y-5 border-b border-[#102B50]/[0.07]">
        <div className="flex items-center justify-between">
          <div className="h-10 w-24 veena-skeleton rounded-xl" />
          <div className="h-7 w-24 veena-skeleton rounded-full" />
        </div>
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="h-24 w-24 rounded-full veena-skeleton shrink-0" />
          <div className="flex-1 w-full space-y-2.5 flex flex-col items-center sm:items-start">
            <div className="h-6 w-48 veena-skeleton rounded-full" />
            <div className="h-4 w-32 veena-skeleton rounded-full" />
            <div className="flex gap-2 pt-1">
              <div className="h-7 w-28 veena-skeleton rounded-full" />
              <div className="h-7 w-28 veena-skeleton rounded-full" />
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="h-16 veena-skeleton rounded-2xl" />
          <div className="h-16 veena-skeleton rounded-2xl" />
          <div className="h-16 veena-skeleton rounded-2xl" />
          <div className="h-16 veena-skeleton rounded-2xl" />
        </div>
        <div className="h-3 w-full veena-skeleton rounded-full" />
        <div className="grid grid-cols-5 gap-2.5">
          {Array.from({ length: 15 }).map((_, idx) => (
            <div key={idx} className="h-16 veena-skeleton rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
