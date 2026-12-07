"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  MessageCircle,
  Phone,
  PhoneOff,
  X,
} from "lucide-react";
import { normalizeContactPhone } from "@/lib/portal/phone";
import { useIsMobileViewport } from "@/lib/viewport";

interface ProfileContactActionsProps {
  fullName: string;
  roleLabel: "Student" | "Instructor";
  phone?: string | null;
  buttonClassName?: string;
}

export function ProfileContactActions({
  fullName,
  roleLabel,
  phone,
  buttonClassName = "",
}: ProfileContactActionsProps) {
  const isMobile = useIsMobileViewport();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  const normalized = useMemo(() => normalizeContactPhone(phone), [phone]);
  const hasNormalized = Boolean(normalized);
  const callLabel = roleLabel === "Student" ? "Call Student" : "Call Instructor";

  useLayoutEffect(() => {
    if (!open || isMobile !== false || !buttonRef.current) {
      return;
    }

    const updatePosition = () => {
      const trigger = buttonRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const panelWidth = 296;
      const estimatedHeight = hasNormalized ? 242 : 148;
      const margin = 12;

      let left = rect.right - panelWidth;
      if (left < margin) left = margin;
      if (left + panelWidth > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - panelWidth - margin);
      }

      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow >= estimatedHeight + 12 || rect.top < estimatedHeight + 12
          ? Math.min(window.innerHeight - estimatedHeight - margin, rect.bottom + 8)
          : Math.max(margin, rect.top - estimatedHeight - 8);

      setCoords((prev) =>
        prev && prev.top === top && prev.left === left ? prev : { top, left }
      );
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, isMobile, hasNormalized]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (buttonRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  function handleCopy() {
    if (!normalized) return;
    navigator.clipboard
      ?.writeText(normalized.copyValue)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }

  const content = (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#102B50]/[0.08]">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5BB8]">
            {roleLabel} Contact
          </p>
          <p className="text-sm font-bold text-[#102B50] truncate">{fullName}</p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          aria-label="Close contact options"
          className="h-8 w-8 rounded-full bg-[#F0F5FC] text-[#4E607A] hover:text-[#102B50] hover:bg-[#E6F0FD] flex items-center justify-center transition shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {normalized ? (
        <>
          <div className="rounded-xl bg-[#F0F5FC]/90 border border-[#D6E6FB] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[#4E607A]">Registered Mobile</p>
            <p className="text-sm font-bold text-[#102B50] tracking-tight mt-0.5 select-all">
              {normalized.display}
            </p>
          </div>

          <div className="space-y-2">
            <a
              href={normalized.telHref}
              onClick={(e) => e.stopPropagation()}
              className="w-full min-h-[44px] px-4 rounded-full bg-[#1E5BB8] hover:bg-[#154A9E] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(30,91,184,0.45)] transition duration-150"
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span>{callLabel}</span>
            </a>

            {normalized.whatsappHref && (
              <a
                href={normalized.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="w-full min-h-[44px] px-4 rounded-full bg-[#EAF8EE] hover:bg-[#DCF3E3] border border-[#BBE7C9] text-[#146C35] text-xs font-semibold inline-flex items-center justify-center gap-2 transition duration-150"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopy();
              }}
              className="w-full min-h-[44px] px-4 rounded-full bg-white hover:bg-[#F0F5FC] border border-[#102B50]/15 text-[#102B50] text-xs font-semibold inline-flex items-center justify-center gap-2 transition duration-150"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                  <span>Phone Number Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                  <span>Copy Phone Number</span>
                </>
              )}
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-[#F6F8FB] border border-[#102B50]/[0.08] px-3.5 py-4 text-center space-y-1.5">
          <div className="mx-auto h-9 w-9 rounded-full bg-[#E6F0FD] text-[#4E607A] flex items-center justify-center">
            <PhoneOff className="h-4 w-4" />
          </div>
          <p className="text-xs font-semibold text-[#102B50]">
            Contact Unavailable
          </p>
          <p className="text-[11px] text-[#4E607A]">
            No registered phone number is available for this {roleLabel.toLowerCase()}.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-card-interactive="true"
        data-testid="mini-profile-contact-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setCopied(false);
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F0F5FC] active:scale-[0.985] border border-[#1E5BB8]/45 hover:border-[#1E5BB8] text-[#102B50] text-[13px] @[760px]:text-[13.5px] font-semibold min-h-[44px] @[580px]:min-h-[42px] px-4 @[580px]:px-5 shadow-[0_2px_8px_-3px_rgba(16,43,80,0.08)] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5BB8] focus-visible:ring-offset-2 motion-reduce:transition-none ${buttonClassName}`}
      >
        <Phone className="h-4 w-4 text-[#1E5BB8] shrink-0" />
        <span>Contact</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          isMobile === true ? (
            <div
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-label={`${fullName} contact options`}
              data-testid="mini-profile-contact-sheet"
              className="fixed inset-0 z-[70] md:hidden flex items-end justify-center"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
            >
              <div
                className="fixed inset-0 bg-[#102B50]/38 backdrop-blur-xs"
                aria-hidden="true"
              />
              <div
                ref={panelRef}
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 w-full rounded-t-3xl bg-white border-t border-[#D6E6FB] shadow-[0_-16px_42px_rgba(16,43,80,0.20)] px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] veena-mobile-sheet-enter"
              >
                <div className="flex justify-center pb-3">
                  <span className="h-1 w-10 rounded-full bg-[#102B50]/15" />
                </div>
                {content}
              </div>
            </div>
          ) : (
            <div
              id={panelId}
              ref={panelRef}
              role="dialog"
              aria-modal="false"
              aria-label={`${fullName} contact options`}
              data-testid="mini-profile-contact-popover"
              onClick={(e) => e.stopPropagation()}
              style={
                coords
                  ? { top: `${coords.top}px`, left: `${coords.left}px` }
                  : { top: "-9999px", left: "-9999px" }
              }
              className="fixed z-[70] w-[296px] rounded-2xl bg-white border border-[#D6E6FB] shadow-[0_20px_48px_-12px_rgba(16,43,80,0.22),0_4px_14px_-4px_rgba(30,91,184,0.12)] p-4 veena-modal-enter"
            >
              {content}
            </div>
          ),
          document.body
        )}
    </>
  );
}
