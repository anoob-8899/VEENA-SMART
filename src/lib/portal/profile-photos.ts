export const MAX_CLIENT_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export type PhotoTargetRole = "student" | "instructor";

export function validateClientPhotoFile(file: File): string | null {
  if (file.size <= 0) return "Selected image is empty.";
  if (file.size > MAX_CLIENT_PHOTO_BYTES) {
    return "Profile photo must be 5 MB or smaller.";
  }
  if (file.type && !ALLOWED_PHOTO_TYPES.has(file.type.toLowerCase())) {
    return "Only JPG, PNG, and WebP photos are supported.";
  }
  return null;
}

export async function uploadProfilePhoto(params: {
  role: PhotoTargetRole;
  file: File;
  studentId?: string;
  instructorId?: string;
  userId?: string;
}): Promise<string> {
  const formData = new FormData();
  formData.append("file", params.file);
  if (params.studentId) formData.append("studentId", params.studentId);
  if (params.instructorId) formData.append("instructorId", params.instructorId);
  if (params.userId) formData.append("userId", params.userId);

  const endpoint =
    params.role === "student" ? "/api/student/profile/photo" : "/api/instructor/profile/photo";
  const res = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });
  const json = (await res.json().catch(() => ({}))) as {
    avatarUrl?: string;
    error?: string;
  };
  if (!res.ok || !json.avatarUrl) {
    throw new Error(json.error ?? "Unable to upload profile photo.");
  }
  return json.avatarUrl;
}

export async function deleteProfilePhoto(params: {
  role: PhotoTargetRole;
  studentId?: string;
  instructorId?: string;
  userId?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.studentId) qs.set("studentId", params.studentId);
  if (params.instructorId) qs.set("instructorId", params.instructorId);
  if (params.userId) qs.set("userId", params.userId);
  const query = qs.toString();

  const base =
    params.role === "student" ? "/api/student/profile/photo" : "/api/instructor/profile/photo";
  const res = await fetch(`${base}${query ? `?${query}` : ""}`, {
    method: "DELETE",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to remove profile photo.");
  }
}
