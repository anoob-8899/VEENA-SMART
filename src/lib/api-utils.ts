import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { FileValidationError } from "./upload-validation";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof FileValidationError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[API Error]", err);
  return NextResponse.json({ error: "Internal server error." }, { status: 500 });
}
