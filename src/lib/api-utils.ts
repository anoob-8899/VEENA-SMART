import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { FileValidationError } from "./upload-validation";

export type ApiErrorCode =
  | "AUTH_REQUIRED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DB_POOL_EXHAUSTED"
  | "DB_TIMEOUT"
  | "DB_UNAVAILABLE"
  | "DB_SCHEMA_MISMATCH"
  | "INTERNAL_ERROR";

export interface ClassifiedApiError {
  code: ApiErrorCode;
  status: number;
  message: string;
  retryable: boolean;
  logLevel: "warn" | "error";
  logTag: string;
}

const POOL_EXHAUSTION_PATTERNS = [
  /EMAXCONNSESSION/i,
  /ECHECKOUTFAILED/i,
  /max clients reached/i,
  /too many clients/i,
  /connection pool/i,
  /timed out fetching a new connection/i,
];

const TIMEOUT_PATTERNS = [
  /ETIMEDOUT/i,
  /timed out/i,
  /statement timeout/i,
  /canceling statement due to statement timeout/i,
];

const UNAVAILABLE_PATTERNS = [
  /can't reach database server/i,
  /server has closed the connection/i,
  /connection terminated unexpectedly/i,
  /ECONNREFUSED/i,
  /ECONNRESET/i,
  /EPIPE/i,
  /socket hang up/i,
];

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "";
}

export function classifyApiError(err: unknown): ClassifiedApiError {
  if (err instanceof AuthError) {
    return {
      code: err.status === 403 ? "FORBIDDEN" : "AUTH_REQUIRED",
      status: err.status,
      message: err.message,
      retryable: false,
      logLevel: "warn",
      logTag: "Auth",
    };
  }

  if (err instanceof FileValidationError) {
    return {
      code: "VALIDATION_ERROR",
      status: err.status,
      message: err.message,
      retryable: false,
      logLevel: "warn",
      logTag: "FileValidation",
    };
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return {
      code: "VALIDATION_ERROR",
      status: 400,
      message: firstIssue?.message || "Invalid request data.",
      retryable: false,
      logLevel: "warn",
      logTag: "Validation",
    };
  }

  const msg = extractErrorMessage(err);

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2024") {
      return {
        code: "DB_POOL_EXHAUSTED",
        status: 503,
        message: "The service is temporarily busy. Please try again in a moment.",
        retryable: true,
        logLevel: "error",
        logTag: "DB Pool Exhausted",
      };
    }
    if (err.code === "P1002" || err.code === "P1008") {
      return {
        code: "DB_TIMEOUT",
        status: 503,
        message: "The request took too long to complete. Please try again.",
        retryable: true,
        logLevel: "error",
        logTag: "DB Timeout",
      };
    }
    if (err.code === "P1001" || err.code === "P1017") {
      return {
        code: "DB_UNAVAILABLE",
        status: 503,
        message: "We're having trouble reaching our servers. Please try again shortly.",
        retryable: true,
        logLevel: "error",
        logTag: "DB Unavailable",
      };
    }
    if (err.code === "P2021" || err.code === "P2022") {
      return {
        code: "DB_SCHEMA_MISMATCH",
        status: 500,
        message: "A temporary system configuration issue occurred. Please contact support.",
        retryable: false,
        logLevel: "error",
        logTag: "DB Schema Mismatch",
      };
    }
    if (err.code === "P2002") {
      return {
        code: "CONFLICT",
        status: 409,
        message: "A record with this unique value already exists.",
        retryable: false,
        logLevel: "warn",
        logTag: "DB Conflict",
      };
    }
    if (err.code === "P2025") {
      return {
        code: "NOT_FOUND",
        status: 404,
        message: "The requested record was not found.",
        retryable: false,
        logLevel: "warn",
        logTag: "DB Not Found",
      };
    }
    if (err.code === "P2003") {
      return {
        code: "VALIDATION_ERROR",
        status: 400,
        message: "Referenced record does not exist or cannot be linked.",
        retryable: false,
        logLevel: "warn",
        logTag: "DB Foreign Key",
      };
    }
  }

  if (
    err instanceof Prisma.PrismaClientUnknownRequestError ||
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    if (POOL_EXHAUSTION_PATTERNS.some((p) => p.test(msg))) {
      return {
        code: "DB_POOL_EXHAUSTED",
        status: 503,
        message: "The service is temporarily busy. Please try again in a moment.",
        retryable: true,
        logLevel: "error",
        logTag: "DB Pool Exhausted",
      };
    }
    if (TIMEOUT_PATTERNS.some((p) => p.test(msg))) {
      return {
        code: "DB_TIMEOUT",
        status: 503,
        message: "The request took too long to complete. Please try again.",
        retryable: true,
        logLevel: "error",
        logTag: "DB Timeout",
      };
    }
    return {
      code: "DB_UNAVAILABLE",
      status: 503,
      message: "We're having trouble reaching our servers. Please try again shortly.",
      retryable: true,
      logLevel: "error",
      logTag: "DB Unavailable",
    };
  }

  // Fallback pattern detection for wrapped errors
  if (POOL_EXHAUSTION_PATTERNS.some((p) => p.test(msg))) {
    return {
      code: "DB_POOL_EXHAUSTED",
      status: 503,
      message: "The service is temporarily busy. Please try again in a moment.",
      retryable: true,
      logLevel: "error",
      logTag: "DB Pool Exhausted",
    };
  }
  if (TIMEOUT_PATTERNS.some((p) => p.test(msg))) {
    return {
      code: "DB_TIMEOUT",
      status: 503,
      message: "The request took too long to complete. Please try again.",
      retryable: true,
      logLevel: "error",
      logTag: "DB Timeout",
    };
  }
  if (UNAVAILABLE_PATTERNS.some((p) => p.test(msg))) {
    return {
      code: "DB_UNAVAILABLE",
      status: 503,
      message: "We're having trouble reaching our servers. Please try again shortly.",
      retryable: true,
      logLevel: "error",
      logTag: "DB Unavailable",
    };
  }

  return {
    code: "INTERNAL_ERROR",
    status: 500,
    message: "Something went wrong while processing your request. Please try again.",
    retryable: false,
    logLevel: "error",
    logTag: "Internal",
  };
}

export function isTransientDatabaseError(err: unknown): boolean {
  const classified = classifyApiError(err);
  return (
    classified.code === "DB_POOL_EXHAUSTED" ||
    classified.code === "DB_TIMEOUT" ||
    classified.code === "DB_UNAVAILABLE"
  );
}

export function generateRequestId(): string {
  return `req_${crypto.randomBytes(6).toString("hex")}`;
}

export function handleApiError(err: unknown, context?: { route?: string; requestId?: string }) {
  const requestId = context?.requestId ?? generateRequestId();
  const classified = classifyApiError(err);

  if (classified.status >= 500) {
    const routeInfo = context?.route ? ` route=${context.route}` : "";
    const prismaCode =
      err instanceof Prisma.PrismaClientKnownRequestError ? ` prismaCode=${err.code}` : "";
    console.error(
      `[API ${classified.logTag}] requestId=${requestId} code=${classified.code}${prismaCode}${routeInfo}`,
      err
    );
  }

  const headers: Record<string, string> = {
    "X-Request-Id": requestId,
    "Cache-Control": "no-store",
  };
  if (classified.retryable) {
    headers["Retry-After"] = "2";
  }

  return NextResponse.json(
    {
      error: classified.message,
      code: classified.code,
      retryable: classified.retryable,
      requestId,
    },
    { status: classified.status, headers }
  );
}
