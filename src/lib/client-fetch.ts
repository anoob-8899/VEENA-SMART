"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface ReliableFetchOptions {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
  /** Maximum retry attempts (default 2 for GET/HEAD, 0 for writes unless idempotent). */
  maxRetries?: number;
  /** Initial backoff delay in ms (default 400). */
  baseDelayMs?: number;
  /** Maximum backoff delay in ms (default 4000). */
  maxDelayMs?: number;
  /** Total time budget across all attempts in ms (default 15000). */
  budgetMs?: number;
  /** Per-attempt timeout in ms (default 10000). */
  attemptTimeoutMs?: number;
  /** Set true only if a non-GET request is safely idempotent. */
  idempotent?: boolean;
  /** Invoked before each automatic retry wait. */
  onRetry?: (info: { attempt: number; maxRetries: number; delayMs: number }) => void;
}

export class ReliableFetchError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  requestId: string | null;
  isAuthError: boolean;
  isNetworkError: boolean;

  constructor(params: {
    message: string;
    status: number;
    code: string;
    retryable: boolean;
    requestId?: string | null;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = "ReliableFetchError";
    this.status = params.status;
    this.code = params.code;
    this.retryable = params.retryable;
    this.requestId = params.requestId ?? null;
    this.isAuthError = params.status === 401 || params.code === "AUTH_REQUIRED";
    this.isNetworkError = Boolean(params.isNetworkError);
  }
}

const TECHNICAL_JARGON_RE = /postgres|postgresql|prisma|pgbouncer|supavisor|emaxconn|sql|econn|stack/i;
const DEFAULT_USER_ERROR = "We’re having trouble refreshing your data.";

export function sanitizeUserErrorMessage(raw: string | undefined | null, status?: number): string {
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 403) {
    return "You do not have permission to view this section.";
  }
  if (!raw || TECHNICAL_JARGON_RE.test(raw)) {
    return DEFAULT_USER_ERROR;
  }
  return raw;
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 502, 503, 504]);
const NON_RETRYABLE_CODES = new Set([
  "AUTH_REQUIRED",
  "FORBIDDEN",
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "CONFLICT",
  "DB_SCHEMA_MISMATCH",
]);

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

function computeBackoffDelayMs(attempt: number, baseDelayMs: number, maxDelayMs: number, retryAfterSec?: number): number {
  if (retryAfterSec && Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.min(retryAfterSec * 1000, maxDelayMs);
  }
  const exp = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
  const jitter = Math.floor(Math.random() * Math.max(100, Math.floor(exp * 0.35)));
  return Math.min(exp + jitter, maxDelayMs);
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

// Deduplicates simultaneous identical GET requests to prevent duplicate bursts
const inFlightGets = new Map<string, Promise<unknown>>();

export async function fetchJsonWithRetry<T>(
  url: string,
  options: ReliableFetchOptions = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const isSafeRead = method === "GET" || method === "HEAD";
  const canRetry = isSafeRead || options.idempotent === true;
  const maxRetries = canRetry ? Math.min(Math.max(options.maxRetries ?? 2, 0), 3) : 0;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const maxDelayMs = options.maxDelayMs ?? 4000;
  const budgetMs = options.budgetMs ?? 15000;
  const attemptTimeoutMs = options.attemptTimeoutMs ?? 10000;

  // Deduplicate concurrent identical GETs when no custom signal/callback is needed,
  // or attach to the in-flight promise cleanly
  const dedupeKey = isSafeRead && !options.onRetry && !options.signal ? `GET:${url}` : null;
  if (dedupeKey && inFlightGets.has(dedupeKey)) {
    return inFlightGets.get(dedupeKey) as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    const startedAt = Date.now();
    let lastError: ReliableFetchError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (options.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const elapsed = Date.now() - startedAt;
      const remainingBudget = budgetMs - elapsed;
      if (attempt > 0 && remainingBudget <= 200) {
        break;
      }

      const attemptController = new AbortController();
      const onParentAbort = () => attemptController.abort();
      options.signal?.addEventListener("abort", onParentAbort, { once: true });

      const timeoutId = setTimeout(
        () => attemptController.abort(),
        Math.min(attemptTimeoutMs, Math.max(1500, remainingBudget))
      );

      try {
        const res = await fetch(url, {
          method,
          headers: options.headers,
          body: options.body,
          signal: attemptController.signal,
          cache: isSafeRead ? "no-store" : undefined,
        });

        clearTimeout(timeoutId);
        options.signal?.removeEventListener("abort", onParentAbort);

        const requestId = res.headers.get("X-Request-Id");

        if (res.ok) {
          return (await res.json()) as T;
        }

        interface ApiErrorBody {
          error?: string;
          code?: string;
          retryable?: boolean;
          requestId?: string;
        }
        let bodyJson: ApiErrorBody | null = null;
        try {
          bodyJson = (await res.json()) as ApiErrorBody;
        } catch {
          bodyJson = null;
        }

        const code = bodyJson?.code ?? (res.status === 401 ? "AUTH_REQUIRED" : res.status === 403 ? "FORBIDDEN" : "HTTP_ERROR");
        const serverSaysRetryable = bodyJson?.retryable === true;
        const isRetryableStatus =
          canRetry &&
          !NON_RETRYABLE_CODES.has(code) &&
          (serverSaysRetryable || RETRYABLE_HTTP_STATUSES.has(res.status));

        const err = new ReliableFetchError({
          message: sanitizeUserErrorMessage(bodyJson?.error, res.status),
          status: res.status,
          code,
          retryable: isRetryableStatus,
          requestId: bodyJson?.requestId ?? requestId,
        });

        lastError = err;

        if (!isRetryableStatus || attempt >= maxRetries) {
          throw err;
        }

        const retryAfterHeader = res.headers.get("Retry-After");
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : undefined;
        const delayMs = computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, retryAfterSec);

        if (Date.now() - startedAt + delayMs >= budgetMs) {
          throw err;
        }

        options.onRetry?.({ attempt: attempt + 1, maxRetries, delayMs });
        await sleepWithAbort(delayMs, options.signal);
      } catch (err) {
        clearTimeout(timeoutId);
        options.signal?.removeEventListener("abort", onParentAbort);

        // If the caller cancelled (page navigation), propagate abort immediately
        if (options.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        if (err instanceof ReliableFetchError) {
          throw err;
        }

        const isTimeout = isAbortError(err);
        const networkErr = new ReliableFetchError({
          message: DEFAULT_USER_ERROR,
          status: isTimeout ? 408 : 0,
          code: isTimeout ? "REQUEST_TIMEOUT" : "NETWORK_ERROR",
          retryable: canRetry,
          isNetworkError: true,
        });
        lastError = networkErr;

        if (!canRetry || attempt >= maxRetries) {
          throw networkErr;
        }

        const delayMs = computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs);
        if (Date.now() - startedAt + delayMs >= budgetMs) {
          throw networkErr;
        }

        options.onRetry?.({ attempt: attempt + 1, maxRetries, delayMs });
        await sleepWithAbort(delayMs, options.signal);
      }
    }

    throw (
      lastError ??
      new ReliableFetchError({
        message: DEFAULT_USER_ERROR,
        status: 503,
        code: "RETRY_EXHAUSTED",
        retryable: true,
      })
    );
  };

  if (!dedupeKey) {
    return execute();
  }

  const promise = execute().finally(() => {
    inFlightGets.delete(dedupeKey);
  });
  inFlightGets.set(dedupeKey, promise);
  return promise;
}

export interface UseReliableQueryResult<T> {
  data: T | null;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
  loading: boolean;
  isRefreshing: boolean;
  isReconnecting: boolean;
  retryAttempt: number;
  error: ReliableFetchError | null;
  lastUpdatedAt: Date | null;
  isStale: boolean;
  refetch: (options?: { forceFresh?: boolean }) => Promise<void>;
}

/**
 * React hook for resilient portal data fetching with:
 * - Bounded automatic retry (max 3) with exponential backoff + jitter
 * - Stale data retention during transient connectivity interruptions
 * - Automatic request cancellation on unmount / navigation
 * - Automatic recovery when browser connectivity returns (`online` event)
 */
export function useReliableQuery<T>(
  url: string | null,
  options?: {
    enabled?: boolean;
    maxRetries?: number;
    budgetMs?: number;
  }
): UseReliableQueryResult<T> {
  const enabled = options?.enabled ?? true;
  const maxRetries = options?.maxRetries ?? 2;
  const budgetMs = options?.budgetMs ?? 15000;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(enabled && url));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [retryAttempt, setRetryAttempt] = useState<number>(0);
  const [error, setError] = useState<ReliableFetchError | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const hasDataRef = useRef<boolean>(false);
  const hasRetryableErrorRef = useRef<boolean>(false);

  const runFetch = useCallback(
    async (opts?: { forceFresh?: boolean }) => {
      if (!url || !enabled) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (hasDataRef.current) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      hasRetryableErrorRef.current = false;
      setRetryAttempt(0);
      setIsReconnecting(false);

      const targetUrl =
        opts?.forceFresh && !url.includes("fresh=1")
          ? `${url}${url.includes("?") ? "&" : "?"}fresh=1`
          : url;

      try {
        const result = await fetchJsonWithRetry<T>(targetUrl, {
          signal: controller.signal,
          maxRetries,
          budgetMs,
          onRetry: ({ attempt }) => {
            if (!controller.signal.aborted) {
              setIsReconnecting(true);
              setRetryAttempt(attempt);
            }
          },
        });

        if (controller.signal.aborted) return;

        hasDataRef.current = true;
        hasRetryableErrorRef.current = false;
        setData(result);
        setError(null);
        setLastUpdatedAt(new Date());
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;

        const normalized =
          err instanceof ReliableFetchError
            ? err
            : new ReliableFetchError({
                message: DEFAULT_USER_ERROR,
                status: 500,
                code: "UNKNOWN_ERROR",
                retryable: true,
              });

        // Clear protected stale data immediately on authentication/authorization failure
        if (normalized.isAuthError || normalized.status === 403) {
          hasDataRef.current = false;
          setData(null);
          setLastUpdatedAt(null);
        }

        hasRetryableErrorRef.current = normalized.retryable;
        setError(normalized);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setIsRefreshing(false);
          setIsReconnecting(false);
          setRetryAttempt(0);
        }
      }
    },
    [url, enabled, maxRetries, budgetMs]
  );

  useEffect(() => {
    if (!url || !enabled) return;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    fetchJsonWithRetry<T>(url, {
      signal: controller.signal,
      maxRetries,
      budgetMs,
      onRetry: ({ attempt }) => {
        if (!controller.signal.aborted) {
          setIsReconnecting(true);
          setRetryAttempt(attempt);
        }
      },
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        hasDataRef.current = true;
        hasRetryableErrorRef.current = false;
        setData(result);
        setError(null);
        setLastUpdatedAt(new Date());
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        const normalized =
          err instanceof ReliableFetchError
            ? err
            : new ReliableFetchError({
                message: DEFAULT_USER_ERROR,
                status: 500,
                code: "UNKNOWN_ERROR",
                retryable: true,
              });
        if (normalized.isAuthError || normalized.status === 403) {
          hasDataRef.current = false;
          setData(null);
          setLastUpdatedAt(null);
        }
        hasRetryableErrorRef.current = normalized.retryable;
        setError(normalized);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setIsRefreshing(false);
          setIsReconnecting(false);
          setRetryAttempt(0);
        }
      });

    return () => {
      controller.abort();
    };
  }, [url, enabled, maxRetries, budgetMs]);

  // Automatically recover when browser network connectivity returns
  useEffect(() => {
    if (!enabled || !url) return;
    const handleOnline = () => {
      if (hasRetryableErrorRef.current) {
        void runFetch({ forceFresh: true });
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [enabled, url, runFetch]);

  const isStale = Boolean(data && (error || isReconnecting));

  return {
    data,
    setData,
    loading,
    isRefreshing,
    isReconnecting,
    retryAttempt,
    error,
    lastUpdatedAt,
    isStale,
    refetch: runFetch,
  };
}

export function formatLastUpdated(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
