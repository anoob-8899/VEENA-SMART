"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import {
  Camera,
  Download,
  ExternalLink,
  FileBadge2,
  FileText,
  Lock,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  deleteDocument,
  DOCUMENT_CATEGORY_LABELS,
  formatFileSize,
  getSignedDocumentAccessUrl,
  listDocuments,
  uploadDocument,
  validateClientDocumentFile,
} from "@/lib/portal/documents";
import {
  deleteProfilePhoto,
  uploadProfilePhoto,
  validateClientPhotoFile,
  type PhotoTargetRole,
} from "@/lib/portal/profile-photos";
import type { DocumentCategory, DocumentItem } from "@/lib/portal/types";

export function MobileBottomSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 md:hidden flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#102B50]/35 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-h-[88dvh] flex flex-col rounded-t-3xl bg-[#F6F8FB] border-t border-white/90 shadow-[0_-12px_40px_rgba(16,43,80,0.18)] veena-mobile-sheet-enter">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="h-1 w-10 rounded-full bg-[#102B50]/15" />
        </div>
        <div className="px-4 pb-3 pt-1 flex items-start justify-between gap-3 border-b border-[#102B50]/[0.06] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#102B50] truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#4E607A] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="h-9 w-9 rounded-full veena-btn-secondary flex items-center justify-center text-[#102B50] shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {children}
        </div>

        {footer && (
          <div className="px-4 py-3 border-t border-[#102B50]/[0.06] bg-white/85 backdrop-blur-md shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function MobilePageHeader({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[#102B50] leading-snug">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[#4E607A] mt-0.5 leading-relaxed">{subtitle}</p>
          )}
        </div>
        {badge && <div className="shrink-0 pt-0.5">{badge}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function MobilePillTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: Array<{ key: T; label: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto veena-mobile-scroll-tabs pb-1 -mx-1 px-1">
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition ${
              active
                ? "bg-[#1E5BB8] text-white shadow-xs"
                : "bg-white/80 text-[#4E607A] border border-white/90"
            }`}
          >
            {item.label}
            {typeof item.count === "number" ? ` (${item.count})` : ""}
          </button>
        );
      })}
    </div>
  );
}

export function MobilePhotoManager({
  role,
  fullName,
  avatarUrl,
  studentId,
  instructorId,
  userId,
  disabled = false,
  disabledReason,
  onChanged,
  onProfileTap,
}: {
  role: PhotoTargetRole;
  fullName: string;
  avatarUrl?: string | null;
  studentId?: string;
  instructorId?: string;
  userId?: string;
  disabled?: boolean;
  disabledReason?: string;
  onChanged: (nextAvatarUrl: string | null) => void;
  onProfileTap?: () => void;
}) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || disabled) return;

    const validationError = validateClientPhotoFile(file);
    if (validationError) {
      setError(validationError);
      setStatus(null);
      return;
    }

    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const nextUrl = await uploadProfilePhoto({
        role,
        file,
        studentId,
        instructorId,
        userId,
      });
      onChanged(nextUrl);
      setStatus("Profile photo updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (disabled || !avatarUrl) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await deleteProfilePhoto({ role, studentId, instructorId, userId });
      onChanged(null);
      setStatus("Profile photo removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="veena-card p-4 space-y-3" data-testid="mobile-photo-manager">
      {onProfileTap ? (
        <button
          type="button"
          onClick={onProfileTap}
          data-testid="student-photo-manager-profile-trigger"
          className="w-full flex items-center gap-3.5 text-left rounded-2xl transition active:scale-[0.99]"
          aria-label={`View expanded profile for ${fullName}`}
        >
          <div className="h-16 w-16 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/20 flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xl font-semibold text-[#102B50]">
                {fullName.charAt(0).toUpperCase() || "V"}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#102B50] truncate">{fullName}</p>
            <p className="text-[11px] text-[#4E607A] mt-0.5">
              Tap to view profile card • JPG, PNG or WebP up to 5 MB.
            </p>
          </div>
        </button>
      ) : (
        <div className="flex items-center gap-3.5">
          <div className="h-16 w-16 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/20 flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xl font-semibold text-[#102B50]">
                {fullName.charAt(0).toUpperCase() || "V"}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#102B50] truncate">{fullName}</p>
            <p className="text-[11px] text-[#4E607A] mt-0.5">
              JPG, PNG or WebP up to 5 MB (stored securely via Cloudinary).
            </p>
          </div>
        </div>
      )}

      {disabled && disabledReason && (
        <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] text-[#9B6B16] flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{disabledReason}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50/90 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
          {error}
        </div>
      )}
      {status && (
        <div className="rounded-xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/20 px-3 py-2 text-xs font-semibold text-[#102B50]">
          {status}
        </div>
      )}

      <div className="flex items-center gap-2">
        <label
          htmlFor={inputId}
          className={`flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold ${
            disabled || busy
              ? "veena-btn-secondary opacity-50 pointer-events-none"
              : "veena-btn-primary cursor-pointer"
          }`}
        >
          <Camera className="h-4 w-4" />
          {busy ? "Uploading..." : avatarUrl ? "Change Photo" : "Upload Photo"}
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={disabled || busy}
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>
        {avatarUrl && !disabled && (
          <button
            type="button"
            disabled={busy}
            onClick={handleRemove}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-red-200/80 bg-white text-xs font-semibold text-[#C84B47] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

export function MobileDocumentManager({
  allowedCategories,
  studentId,
  instructorId,
  ownerId,
  readOnly = false,
  disabledReason,
  title = "Licences & Private Documents",
}: {
  allowedCategories: DocumentCategory[];
  studentId?: string;
  instructorId?: string;
  ownerId?: string;
  readOnly?: boolean;
  disabledReason?: string;
  title?: string;
}) {
  const fileInputId = useId();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [category, setCategory] = useState<DocumentCategory>(
    allowedCategories[0] ?? "OTHER"
  );
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listDocuments({ studentId, instructorId, ownerId });
      setDocuments(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load documents.");
    } finally {
      setLoading(false);
    }
  }, [studentId, instructorId, ownerId]);

  useEffect(() => {
    let active = true;
    listDocuments({ studentId, instructorId, ownerId })
      .then((list) => {
        if (active) setDocuments(list);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load documents.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studentId, instructorId, ownerId]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || readOnly) return;

    const validationError = validateClientDocumentFile(file);
    if (validationError) {
      setError(validationError);
      setMessage(null);
      return;
    }

    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      const created = await uploadDocument({
        file,
        category,
        studentId,
        instructorId,
        ownerId,
      });
      setDocuments((prev) => [created, ...prev]);
      setMessage(`${DOCUMENT_CATEGORY_LABELS[category]} uploaded securely.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleOpen(docId: string, mode: "view" | "download") {
    setBusyDocId(docId);
    setError(null);
    try {
      const { url, originalFilename } = await getSignedDocumentAccessUrl(docId, mode);
      if (mode === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = originalFilename;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open document.");
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDelete(docId: string) {
    if (readOnly) return;
    setBusyDocId(docId);
    setError(null);
    setMessage(null);
    try {
      await deleteDocument(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setConfirmDeleteId(null);
      setMessage("Document deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete document.");
    } finally {
      setBusyDocId(null);
    }
  }

  return (
    <div className="veena-card p-4 space-y-3.5" data-testid="mobile-document-manager">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileBadge2 className="h-4 w-4 text-[#1E5BB8] shrink-0" />
          <h3 className="text-sm font-semibold text-[#102B50] truncate">{title}</h3>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-[#E6F0FD] text-[#102B50] text-[10px] font-semibold shrink-0">
          Private ({documents.length})
        </span>
      </div>

      {disabledReason && (
        <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] text-[#9B6B16] flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{disabledReason}</span>
        </div>
      )}

      {!readOnly && (
        <div className="rounded-2xl bg-[#F0F5FC]/90 border border-white p-3 space-y-2.5">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-[#4E607A]">
              Document Type
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              disabled={uploading}
              className="w-full px-3 py-2.5 veena-input text-xs font-semibold"
            >
              {allowedCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {DOCUMENT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <label
            htmlFor={fileInputId}
            className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold ${
              uploading
                ? "veena-btn-secondary opacity-60 pointer-events-none"
                : "veena-btn-primary cursor-pointer"
            }`}
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading Securely..." : "Upload Document (JPG / PNG / WebP / PDF)"}
            <input
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={uploading}
              onChange={handleUpload}
              className="hidden"
            />
          </label>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50/90 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37] flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={loadDocs} className="underline shrink-0">
            Retry
          </button>
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/20 px-3 py-2 text-xs font-semibold text-[#102B50]">
          {message}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="h-14 veena-skeleton" />
          <div className="h-14 veena-skeleton" />
        </div>
      ) : documents.length === 0 ? (
        <p className="text-xs text-[#4E607A] py-2 text-center">
          No private documents uploaded yet.
        </p>
      ) : (
        <div className="space-y-2.5">
          {documents.map((doc) => {
            const busy = busyDocId === doc.id;
            const confirming = confirmDeleteId === doc.id;
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-white/80 border border-white p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#102B50] truncate">
                        {doc.originalFilename}
                      </p>
                      <p className="text-[11px] text-[#4E607A]">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]} • {formatFileSize(doc.bytes)} •{" "}
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>

                {confirming ? (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#102B50]/[0.06]">
                    <span className="text-[11px] font-semibold text-[#B83B37]">
                      Delete permanently?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg veena-btn-secondary text-[11px] font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(doc.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#C84B47] text-white text-[11px] font-semibold"
                      >
                        {busy ? "Deleting..." : "Confirm"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleOpen(doc.id, "view")}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl veena-btn-secondary text-[11px] font-semibold text-[#102B50]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      View
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleOpen(doc.id, "download")}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl veena-btn-secondary text-[11px] font-semibold text-[#102B50]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Download
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(doc.id)}
                        aria-label={`Delete ${doc.originalFilename}`}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-red-200/80 bg-red-50/70 text-[#C84B47] inline-flex items-center justify-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
