"use client";

import type { ReactNode } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Loader2 } from "lucide-react";

export function LoadingState({ label = "Loading data..." }: { label?: string }) {
  return (
    <div className="veena-card p-10 flex flex-col items-center justify-center text-center gap-4">
      <div className="h-11 w-11 rounded-2xl bg-[#E6F0FD]/70 border border-white/80 flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E5BB8]" />
      </div>
      <p className="text-sm font-medium text-[#4E607A]">{label}</p>
      <div className="w-full max-w-sm space-y-2 mt-1">
        <div className="h-2.5 w-3/4 mx-auto veena-skeleton" />
        <div className="h-2.5 w-1/2 mx-auto veena-skeleton" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="veena-card p-10 flex flex-col items-center justify-center text-center gap-3">
      <div className="h-12 w-12 rounded-2xl bg-[#F0F5FC] border border-white/80 shadow-xs text-[#1E5BB8] flex items-center justify-center">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-[#102B50]">{title}</h3>
      <p className="text-sm text-[#4E607A] max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-red-200/80 bg-red-50/80 backdrop-blur-md p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-[#C84B47] shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-semibold text-[#102B50]">Unable to load data</h4>
          <p className="text-sm text-[#4E607A] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-xl bg-white/85 border border-red-200/80 text-xs font-semibold text-[#C84B47] hover:bg-white transition"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-[#102B50]/25 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="veena-panel veena-modal-enter max-w-md w-full p-6">
        <h3 className="text-lg font-semibold text-[#102B50]">{title}</h3>
        <p className="text-sm text-[#4E607A] mt-2 leading-relaxed">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 veena-btn-secondary text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white transition ${
              danger
                ? "bg-[#C84B47] hover:bg-red-700 shadow-sm"
                : "veena-btn-primary"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-4 border-t border-[#102B50]/[0.06]">
      <span className="text-xs text-[#4E607A]">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="p-2 veena-btn-secondary disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4 text-[#102B50]" />
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="p-2 veena-btn-secondary disabled:opacity-40"
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4 text-[#102B50]" />
        </button>
      </div>
    </div>
  );
}
