import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from "cloudinary";

if (typeof window !== "undefined") {
  throw new Error("src/lib/integrations/cloudinary.ts is a server-only module and cannot be used in the browser.");
}

export const CLOUDINARY_FOLDERS = {
  STUDENT_PROFILES: "veena-smart/student-profiles",
  INSTRUCTOR_PROFILES: "veena-smart/instructor-profiles",
  STUDENT_DOCUMENTS: "veena-smart/student-documents",
  INSTRUCTOR_DOCUMENTS: "veena-smart/instructor-documents",
} as const;

export type CloudinaryFolder = (typeof CLOUDINARY_FOLDERS)[keyof typeof CLOUDINARY_FOLDERS];
export type CloudinaryResourceType = "image" | "raw";
export type CloudinaryDeliveryType = "upload" | "authenticated";

export interface CloudinaryUploadParams {
  buffer: Buffer;
  folder: CloudinaryFolder;
  resourceType?: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
  publicId?: string;
  allowedFormats?: string[];
  filenameOverride?: string;
  overwrite?: boolean;
}

export interface CloudinaryUploadResult {
  publicId: string;
  secureUrl: string;
  resourceType: CloudinaryResourceType;
  format: string;
  bytes: number;
  deliveryType: CloudinaryDeliveryType;
}

export interface CloudinaryDeleteParams {
  publicId: string;
  resourceType?: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
}

export interface CloudinarySignedDownloadParams {
  publicId: string;
  resourceType?: CloudinaryResourceType;
  format?: string | null;
  expiresInSeconds?: number;
  attachment?: boolean;
}

function getRequiredEnvConfig(): { cloudName: string; apiKey: string; apiSecret: string } {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  const missing: string[] = [];
  if (!cloudName) missing.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missing.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missing.push("CLOUDINARY_API_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Cloudinary is not configured. Missing required environment variable(s): ${missing.join(", ")}.`
    );
  }

  return {
    cloudName: cloudName!,
    apiKey: apiKey!,
    apiSecret: apiSecret!,
  };
}

let isConfigured = false;

function getConfiguredCloudinary() {
  const { cloudName, apiKey, apiSecret } = getRequiredEnvConfig();

  if (!isConfigured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    isConfigured = true;
  }

  return cloudinary;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

/**
 * Uploads a validated file buffer to Cloudinary.
 * Must only be called from an authorized server-side API route after role, ownership,
 * MIME type, and file size checks have passed.
 */
export async function uploadBufferToCloudinary(
  params: CloudinaryUploadParams
): Promise<CloudinaryUploadResult> {
  const client = getConfiguredCloudinary();
  const resourceType: CloudinaryResourceType = params.resourceType ?? "image";
  const deliveryType: CloudinaryDeliveryType = params.deliveryType ?? "authenticated";

  const options: UploadApiOptions = {
    folder: params.folder,
    resource_type: resourceType,
    type: deliveryType,
    overwrite: params.overwrite ?? false,
    unique_filename: !params.publicId,
    use_filename: false,
    ...(params.publicId ? { public_id: params.publicId } : {}),
    ...(params.allowedFormats?.length ? { allowed_formats: params.allowedFormats } : {}),
    ...(params.filenameOverride ? { filename_override: params.filenameOverride } : {}),
  };

  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = client.uploader.upload_stream(options, (error, response) => {
      if (error || !response) {
        reject(error ?? new Error("Cloudinary upload failed without a response."));
        return;
      }
      resolve(response);
    });
    stream.end(params.buffer);
  });

  return {
    publicId: result.public_id,
    secureUrl: result.secure_url,
    resourceType: result.resource_type === "raw" ? "raw" : "image",
    format: result.format ?? "",
    bytes: result.bytes,
    deliveryType,
  };
}

/**
 * Deletes an asset from Cloudinary by its stored server-side publicId.
 * Must only be called from an authorized API route after ownership verification.
 */
export async function deleteFromCloudinary(
  params: CloudinaryDeleteParams
): Promise<{ result: string }> {
  const client = getConfiguredCloudinary();
  const response = await client.uploader.destroy(params.publicId, {
    resource_type: params.resourceType ?? "image",
    type: params.deliveryType ?? "authenticated",
    invalidate: true,
  });

  return {
    result: typeof response?.result === "string" ? response.result : "unknown",
  };
}

/**
 * Generates a short-lived signed HTTPS URL for authenticated private documents.
 * Never store the returned URL permanently; generate it on demand per authorized request.
 */
export function getSignedDocumentUrl(params: CloudinarySignedDownloadParams): string {
  const client = getConfiguredCloudinary();
  const resourceType: CloudinaryResourceType = params.resourceType ?? "image";
  const ttlSeconds = Math.max(30, Math.min(params.expiresInSeconds ?? 120, 600));
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;

  return client.utils.private_download_url(params.publicId, params.format ?? "", {
    resource_type: resourceType,
    type: "authenticated",
    expires_at: expiresAt,
    attachment: params.attachment ?? false,
  });
}
