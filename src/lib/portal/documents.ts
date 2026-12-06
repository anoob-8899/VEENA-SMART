import type { DocumentCategory, DocumentItem } from "./types";

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  LEARNER_LICENCE: "Learner's Licence",
  DRIVING_LICENCE: "Driving Licence",
  INSTRUCTOR_LICENCE: "Instructor Licence",
  OTHER: "Supporting Document",
};

export const MAX_CLIENT_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ALLOWED_DOCUMENT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateClientDocumentFile(file: File): string | null {
  if (file.size <= 0) return "Selected file is empty.";
  if (file.size > MAX_CLIENT_DOCUMENT_BYTES) {
    return "Document must be 10 MB or smaller.";
  }
  if (file.type && !ALLOWED_DOCUMENT_TYPES.has(file.type.toLowerCase())) {
    return "Only JPG, PNG, WebP images or PDF files are supported.";
  }
  return null;
}

export async function listDocuments(params?: {
  studentId?: string;
  instructorId?: string;
  ownerId?: string;
  category?: DocumentCategory;
}): Promise<DocumentItem[]> {
  const qs = new URLSearchParams();
  if (params?.studentId) qs.set("studentId", params.studentId);
  if (params?.instructorId) qs.set("instructorId", params.instructorId);
  if (params?.ownerId) qs.set("ownerId", params.ownerId);
  if (params?.category) qs.set("category", params.category);

  const query = qs.toString();
  const res = await fetch(`/api/documents${query ? `?${query}` : ""}`);
  const json = (await res.json().catch(() => ({}))) as {
    documents?: DocumentItem[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to load documents.");
  }
  return json.documents ?? [];
}

export async function uploadDocument(params: {
  file: File;
  category: DocumentCategory;
  studentId?: string;
  instructorId?: string;
  ownerId?: string;
}): Promise<DocumentItem> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("category", params.category);
  if (params.studentId) formData.append("studentId", params.studentId);
  if (params.instructorId) formData.append("instructorId", params.instructorId);
  if (params.ownerId) formData.append("ownerId", params.ownerId);

  const res = await fetch("/api/documents", {
    method: "POST",
    body: formData,
  });
  const json = (await res.json().catch(() => ({}))) as {
    document?: DocumentItem;
    error?: string;
  };
  if (!res.ok || !json.document) {
    throw new Error(json.error ?? "Unable to upload document.");
  }
  return json.document;
}

export async function deleteDocument(documentId: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to delete document.");
  }
}

export async function getSignedDocumentAccessUrl(
  documentId: string,
  mode: "view" | "download"
): Promise<{ url: string; originalFilename: string }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/${mode}`);
  const json = (await res.json().catch(() => ({}))) as {
    url?: string;
    originalFilename?: string;
    error?: string;
  };
  if (!res.ok || !json.url) {
    throw new Error(json.error ?? "Unable to open document.");
  }
  return {
    url: json.url,
    originalFilename: json.originalFilename ?? "document",
  };
}
