import crypto from "crypto";
import type { CloudinaryResourceType } from "@/lib/integrations/cloudinary";

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export type UploadKind = "PROFILE_PHOTO" | "LICENCE_DOCUMENT";

export interface ValidatedUploadFile {
  buffer: Buffer;
  detectedMime: string;
  extension: string;
  resourceType: CloudinaryResourceType;
  bytes: number;
  originalFilename: string;
  serverPublicId: string;
}

export class FileValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

interface SignatureSpec {
  mime: string;
  extensions: string[];
  canonicalExt: string;
  resourceType: CloudinaryResourceType;
}

const SIGNATURES: SignatureSpec[] = [
  {
    mime: "image/jpeg",
    extensions: ["jpg", "jpeg"],
    canonicalExt: "jpg",
    resourceType: "image",
  },
  {
    mime: "image/png",
    extensions: ["png"],
    canonicalExt: "png",
    resourceType: "image",
  },
  {
    mime: "image/webp",
    extensions: ["webp"],
    canonicalExt: "webp",
    resourceType: "image",
  },
  {
    mime: "application/pdf",
    extensions: ["pdf"],
    canonicalExt: "pdf",
    resourceType: "raw",
  },
];

function detectFileSignature(buffer: Buffer): SignatureSpec | null {
  if (buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return SIGNATURES[0];
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return SIGNATURES[1];
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return SIGNATURES[2];
  }

  // PDF: %PDF- (allow optional UTF-8 BOM or leading whitespace within first 16 bytes)
  const head = buffer.subarray(0, Math.min(buffer.length, 64)).toString("latin1").trimStart();
  if (head.startsWith("%PDF-")) {
    return SIGNATURES[3];
  }

  return null;
}

export function sanitizeOriginalFilename(filename: string | undefined | null): string {
  const base = (filename ?? "upload")
    .replace(/[/\\]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!base) return "upload";
  return base.slice(0, 180);
}

function extractExtension(filename: string): string | null {
  const lastDot = filename.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === filename.length - 1) return null;
  return filename.slice(lastDot + 1).toLowerCase();
}

/**
 * Checks Content-Length before buffering multipart form data to reject obviously oversized payloads early.
 */
export function assertRequestWithinSizeLimit(req: Request, maxFileBytes: number): void {
  const contentLengthHeader = req.headers.get("content-length");
  if (!contentLengthHeader) return;
  const contentLength = Number(contentLengthHeader);
  // Allow up to 128 KB for multipart boundaries and form fields
  if (Number.isFinite(contentLength) && contentLength > maxFileBytes + 128 * 1024) {
    throw new FileValidationError(
      `Upload exceeds the maximum allowed size of ${Math.round(maxFileBytes / (1024 * 1024))} MB.`,
      413
    );
  }
}

/**
 * Validates a multipart File on the server using magic-byte signatures, MIME consistency,
 * extension consistency, and strict size bounds.
 */
export async function validateUploadedFile(
  fileEntry: FormDataEntryValue | null,
  kind: UploadKind
): Promise<ValidatedUploadFile> {
  if (!fileEntry || typeof fileEntry === "string") {
    throw new FileValidationError("A file is required.", 400);
  }

  const maxBytes = kind === "PROFILE_PHOTO" ? MAX_PROFILE_PHOTO_BYTES : MAX_DOCUMENT_BYTES;
  const allowedMimes =
    kind === "PROFILE_PHOTO"
      ? new Set(["image/jpeg", "image/png", "image/webp"])
      : new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

  if (fileEntry.size <= 0) {
    throw new FileValidationError("Uploaded file is empty.", 400);
  }

  if (fileEntry.size > maxBytes) {
    throw new FileValidationError(
      `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      413
    );
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length === 0) {
    throw new FileValidationError("Uploaded file is empty.", 400);
  }

  if (buffer.length > maxBytes) {
    throw new FileValidationError(
      `File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      413
    );
  }

  const signature = detectFileSignature(buffer);
  if (!signature || !allowedMimes.has(signature.mime)) {
    throw new FileValidationError(
      kind === "PROFILE_PHOTO"
        ? "Unsupported or malformed image. Only valid JPEG, PNG, and WebP images are allowed."
        : "Unsupported or malformed file. Only valid JPEG, PNG, WebP, and PDF files are allowed.",
      415
    );
  }

  const originalFilename = sanitizeOriginalFilename(fileEntry.name);
  const ext = extractExtension(originalFilename);
  if (ext && !signature.extensions.includes(ext)) {
    throw new FileValidationError(
      `File extension '.${ext}' does not match the detected file content (${signature.mime}).`,
      400
    );
  }

  const claimedMime = fileEntry.type?.toLowerCase().trim();
  if (claimedMime && claimedMime !== "application/octet-stream") {
    const normalizedClaimed = claimedMime === "image/jpg" ? "image/jpeg" : claimedMime;
    if (normalizedClaimed !== signature.mime) {
      throw new FileValidationError(
        `Declared Content-Type '${claimedMime}' does not match detected file content (${signature.mime}).`,
        400
      );
    }
  }

  // Basic structural sanity check for PDFs
  if (signature.mime === "application/pdf") {
    const tail = buffer.subarray(Math.max(0, buffer.length - 1024)).toString("latin1");
    if (!tail.includes("%%EOF")) {
      throw new FileValidationError("Malformed PDF file: missing EOF marker.", 400);
    }
  }

  const uuid = crypto.randomUUID();
  const serverPublicId =
    signature.resourceType === "raw" ? `${uuid}.${signature.canonicalExt}` : uuid;

  return {
    buffer,
    detectedMime: signature.mime,
    extension: signature.canonicalExt,
    resourceType: signature.resourceType,
    bytes: buffer.length,
    originalFilename,
    serverPublicId,
  };
}
