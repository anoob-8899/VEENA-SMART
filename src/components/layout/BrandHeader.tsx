import Image from "next/image";
import Link from "next/link";

interface BrandHeaderProps {
  href?: string;
  compact?: boolean;
  darkText?: boolean;
}

export function BrandHeader({ href = "/", compact = false, darkText = true }: BrandHeaderProps) {
  return (
    <Link href={href} className="inline-flex items-center gap-3 shrink-0 group no-underline">
      <div className="relative h-11 w-11 rounded-xl bg-white border border-[#102B50]/10 p-1 flex items-center justify-center overflow-hidden shadow-[0_4px_14px_-2px_rgba(16,43,80,0.08)] transition-transform duration-200 group-hover:scale-[1.03] shrink-0">
        <Image
          src="/images/veena-logo.png"
          alt="Veena Driving School Logo"
          width={40}
          height={40}
          className="object-contain h-full w-full"
          priority
        />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`block text-sm sm:text-[15px] font-bold tracking-tight whitespace-nowrap ${
              darkText ? "text-[#102B50]" : "text-white"
            }`}
          >
            Veena Driving School
          </span>
          <span
            className={`block text-[11px] font-medium whitespace-nowrap ${
              darkText ? "text-[#4E607A]" : "text-white/80"
            }`}
          >
            Changanassery, Kerala
          </span>
        </div>
      )}
    </Link>
  );
}
