import type { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  percentage?: number;
  icon?: ReactNode;
  accent?: "white" | "light-blue" | "navy";
  segments?: number;
}

export function StatCard({
  title,
  value,
  subtitle,
  percentage,
  icon,
  accent = "white",
  segments = 8,
}: StatCardProps) {
  const filledSegments =
    typeof percentage === "number"
      ? Math.max(0, Math.min(segments, Math.round((percentage / 100) * segments)))
      : 0;

  const containerClass =
    accent === "navy"
      ? "veena-panel veena-card-hover bg-white/80"
      : accent === "light-blue"
        ? "veena-card veena-card-hover bg-[#E6F0FD]/45"
        : "veena-card veena-card-hover";

  return (
    <div className={`p-5 flex flex-col justify-between gap-4 ${containerClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          {icon && (
            <span
              className={`h-8 w-8 rounded-xl flex items-center justify-center border border-white/80 shadow-xs ${
                accent === "navy"
                  ? "bg-[#E6F0FD] text-[#1E5BB8]"
                  : "bg-[#F0F5FC] text-[#1E5BB8]"
              }`}
            >
              {icon}
            </span>
          )}
          <span className="text-[#4E607A]">{title}</span>
        </div>
        {typeof percentage === "number" && (
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50]">
            {percentage}%
          </span>
        )}
      </div>

      <div>
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-2xl sm:text-3xl font-light tracking-tight text-[#102B50] whitespace-nowrap">{value}</span>
          {subtitle && (
            <span className="text-xs text-[#4E607A] truncate">{subtitle}</span>
          )}
        </div>

        {/* Segmented capsule meter */}
        {typeof percentage === "number" && (
          <div className="mt-3 grid grid-cols-8 gap-1.5">
            {Array.from({ length: segments }).map((_, i) => (
              <div
                key={i}
                className={`h-5 rounded-lg transition-colors duration-200 ${
                  i < filledSegments
                    ? "bg-[#1E5BB8] shadow-[0_2px_6px_rgba(30,91,184,0.25)]"
                    : "bg-[#102B50]/[0.07]"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
