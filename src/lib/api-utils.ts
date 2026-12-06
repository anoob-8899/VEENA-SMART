import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { AuthError } from "./auth";
import { FileValidationError } from "./upload-validation";

const TRANSIENT_PRISMA_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

export function isTransientDatabaseError(err: unknown): boolean {
  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return true;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_PRISMA_CODES.has(err.code);
  }
  return false;
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof FileValidationError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (isTransientDatabaseError(err)) {
    console.error("[API Transient DB Error]", err);
    return NextResponse.json(
      { error: "Temporary database connection issue. Please try again." },
      { status: 503 }
    );
  }
  console.error("[API Error]", err);
  return NextResponse.json({ error: "Internal server error." }, { status: 500 });
}
