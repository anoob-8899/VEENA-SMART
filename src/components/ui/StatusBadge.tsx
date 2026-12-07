interface StatusBadgeProps {
  status: string;
}

const STATUS_MAP: Record<string, { bg: string; text: string; dot: string; label?: string }> = {
  ACTIVE: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  APPROVED: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  CONFIRMED: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  COMPLETED: { bg: "bg-[#E6F0FD]/70 border-[#1E5BB8]/20", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  PAID: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  PRESENT: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  AVAILABLE: { bg: "bg-[#E6F0FD]/80 border-[#1E5BB8]/25", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  LIVE: { bg: "bg-[#E6F0FD]/85 border-[#1E5BB8]/30", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "Live" },

  PENDING: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]" },
  WAITING: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]" },
  PARTIAL: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]" },
  LATE: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]" },
  IN_TRAINING: { bg: "bg-white/80 border-[#102B50]/10", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "In Training" },
  ASSIGNED: { bg: "bg-white/80 border-[#102B50]/10", text: "text-[#102B50]", dot: "bg-[#1E5BB8]" },
  IN_PROGRESS: { bg: "bg-white/80 border-[#102B50]/10", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "In Progress" },
  PRACTISING: { bg: "bg-[#E6F0FD]/85 border-[#1E5BB8]/30", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "Practising Now" },
  CALLED: { bg: "bg-amber-50/90 border-amber-300/90", text: "text-[#9B6B16]", dot: "bg-[#C48A20]", label: "Called by Instructor" },
  SCHEDULED: { bg: "bg-white/80 border-[#102B50]/10", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "Scheduled" },
  EXPECTED: { bg: "bg-[#F0F5FC]/90 border-[#102B50]/12", text: "text-[#4E607A]", dot: "bg-[#7C8CA3]", label: "Expected" },
  ARRIVED: { bg: "bg-[#E6F0FD]/90 border-[#1E5BB8]/30", text: "text-[#102B50]", dot: "bg-[#1E5BB8]", label: "Arrived" },
  POSTPONED: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]", label: "Postponed" },
  LAST_KNOWN: { bg: "bg-white/80 border-[#102B50]/10", text: "text-[#4E607A]", dot: "bg-[#4E607A]", label: "Last Known Location" },
  MAINTENANCE: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]" },
  TEMPORARILY_UNAVAILABLE: { bg: "bg-amber-50/85 border-amber-200/80", text: "text-[#9B6B16]", dot: "bg-[#C48A20]", label: "Temporarily Unavailable" },

  REJECTED: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]" },
  CANCELLED: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]" },
  EXPIRED: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]", label: "Expired" },
  ABSENT: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]" },
  REFUNDED: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]" },
  TRACKER_OFFLINE: { bg: "bg-red-50/85 border-red-200/80", text: "text-[#B83B37]", dot: "bg-[#C84B47]", label: "Tracker Offline" },

  INACTIVE: { bg: "bg-[#F0F5FC]/85 border-[#102B50]/10", text: "text-[#4E607A]", dot: "bg-[#7C8CA3]" },
  NOT_STARTED: { bg: "bg-[#F0F5FC]/85 border-[#102B50]/10", text: "text-[#4E607A]", dot: "bg-[#7C8CA3]", label: "Not Started" },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const normalized = status.toUpperCase();
  const cfg = STATUS_MAP[normalized] ?? {
    bg: "bg-[#F0F5FC]/85 border-[#102B50]/10",
    text: "text-[#4E607A]",
    dot: "bg-[#7C8CA3]",
  };
  const display = cfg.label ?? normalized.replace(/_/g, " ");

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border backdrop-blur-xs whitespace-nowrap ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {display}
    </span>
  );
}
