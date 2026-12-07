"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Loader2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { sanitizeUserErrorMessage } from "@/lib/client-fetch";

export function LoadingState({ label = "Loading data..." }: { label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={label}>
      <div className="veena-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#E6F0FD]/80 border border-white/80 flex items-center justify-center shrink-0">
            <Loader2 className="h-4 w-4 animate-spin text-[#1E5BB8]" />
          </div>
          <div className="space-y-1.5 flex-1">
            <p className="text-sm font-medium text-[#102B50]">{label}</p>
            <div className="h-2.5 w-48 max-w-full rounded-md veena-skeleton" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="h-20 rounded-xl veena-skeleton" />
          <div className="h-20 rounded-xl veena-skeleton" />
          <div className="h-20 rounded-xl veena-skeleton" />
        </div>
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

export function ReconnectingPill({
  lastUpdatedLabel,
  retryAttempt,
}: {
  lastUpdatedLabel?: string;
  retryAttempt?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 backdrop-blur-md border border-[#1E5BB8]/20 shadow-xs text-xs text-[#102B50]"
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E5BB8]" />
      <span className="font-medium">
        Reconnecting…{retryAttempt && retryAttempt > 1 ? ` (attempt ${retryAttempt})` : ""}
      </span>
      {lastUpdatedLabel && (
        <span className="text-[#4E607A] hidden sm:inline">• Updated {lastUpdatedLabel}</span>
      )}
    </div>
  );
}

export function StaleDataNotice({
  lastUpdatedLabel,
  onRetry,
  isRefreshing,
}: {
  lastUpdatedLabel?: string;
  onRetry: () => void;
  isRefreshing?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="veena-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-[#1E5BB8]/15"
    >
      <div className="flex items-center gap-2 text-xs text-[#4E607A]">
        <Clock className="h-3.5 w-3.5 text-[#1E5BB8] shrink-0" />
        <span>
          We’re having trouble refreshing your data.
          {lastUpdatedLabel ? ` Showing last updated snapshot from ${lastUpdatedLabel}.` : ""}
        </span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={isRefreshing}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full veena-btn-secondary text-xs font-semibold text-[#102B50] hover:text-[#1E5BB8] disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
        Try again
      </button>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  isAuthError = false,
  requestId,
}: {
  message: string;
  onRetry?: () => void;
  isAuthError?: boolean;
  requestId?: string | null;
}) {
  const safeMessage = sanitizeUserErrorMessage(message, isAuthError ? 401 : undefined);

  return (
    <div className="veena-card p-6 sm:p-7 max-w-xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <div className="h-10 w-10 rounded-2xl bg-[#E6F0FD]/80 border border-white/80 text-[#1E5BB8] flex items-center justify-center shrink-0">
          <WifiOff className="h-5 w-5" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-[#102B50]">
            {isAuthError ? "Session expired" : "We’re having trouble refreshing your data."}
          </h4>
          <p className="text-xs sm:text-sm text-[#4E607A] mt-1 leading-relaxed">
            {isAuthError
              ? safeMessage
              : safeMessage === "We’re having trouble refreshing your data."
                ? "Please check your connection and try again in a moment."
                : safeMessage}
          </p>
          {requestId && (
            <p className="text-[11px] text-[#7C8CA3] mt-1.5 font-mono">Ref: {requestId}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {isAuthError ? (
          <Link
            href="/login?expired=1"
            className="inline-flex items-center gap-1.5 px-4 py-2 veena-btn-primary text-xs font-semibold whitespace-nowrap"
          >
            Sign in again
          </Link>
        ) : (
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 veena-btn-primary text-xs font-semibold whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </button>
          )
        )}
      </div>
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
