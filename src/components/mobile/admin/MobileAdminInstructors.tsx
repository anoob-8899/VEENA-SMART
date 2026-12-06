"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Edit3, FileText, KeyRound, Plus, Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobileDocumentManager,
  MobilePageHeader,
  MobilePhotoManager,
} from "@/components/mobile/MobilePrimitives";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { InstructorMiniProfileCard } from "@/components/profile/InstructorMiniProfileCard";

interface InstructorRow {
  id: string;
  instructorCode: string;
  experienceYears: number;
  licenceNumber?: string | null;
  vehicleCategories: string[];
  specialisations: string[];
  bio: string;
  isAvailable: boolean;
  canEditProfile: boolean;
  isActive: boolean;
  ratingAverage: number;
  reviewCount: number;
  user: { id: string; fullName: string; email: string; phone: string; avatarUrl?: string | null };
  vehicles?: Array<{ id: string }>;
  _count: { students: number; vehicles?: number; bookings: number };
}

export function MobileAdminInstructors() {
  const [instructors, setInstructors] = useState<InstructorRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [issuedCreds, setIssuedCreds] = useState<{
    title: string;
    userCode: string;
    email: string;
    temporaryPassword: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    instructorCode: "",
    password: "",
    generateTempPassword: true,
    experienceYears: 5,
    licenceNumber: "",
    vehicleCategories: ["LMV"] as string[],
    specialisations: "H-Track Precision, Road Driving",
    bio: "",
  });

  const [editTarget, setEditTarget] = useState<InstructorRow | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    experienceYears: 0,
    licenceNumber: "",
    vehicleCategories: [] as string[],
    specialisations: "",
    bio: "",
    isAvailable: true,
    canEditProfile: true,
    isActive: true,
  });

  const [docsTarget, setDocsTarget] = useState<InstructorRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/instructors");
      if (!res.ok) throw new Error("Failed to fetch instructors.");
      setInstructors(((await res.json()) as { instructors: InstructorRow[] }).instructors);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/instructors")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to fetch instructors.");
        return (await res.json()) as { instructors: InstructorRow[] };
      })
      .then((json) => {
        if (active) setInstructors(json.instructors);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openEdit(inst: InstructorRow) {
    setActionError(null);
    setEditTarget(inst);
    setEditForm({
      fullName: inst.user.fullName,
      phone: inst.user.phone,
      experienceYears: inst.experienceYears,
      licenceNumber: inst.licenceNumber ?? "",
      vehicleCategories: [...inst.vehicleCategories],
      specialisations: inst.specialisations.join(", "),
      bio: inst.bio,
      isAvailable: inst.isAvailable,
      canEditProfile: inst.canEditProfile,
      isActive: inst.isActive,
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setActionError(null);
    setActionSuccess(null);
    const res = await fetch(`/api/admin/instructors/${editTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: editForm.fullName,
        phone: editForm.phone,
        experienceYears: Number(editForm.experienceYears),
        licenceNumber: editForm.licenceNumber.trim() || null,
        vehicleCategories: editForm.vehicleCategories,
        specialisations: editForm.specialisations
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        bio: editForm.bio,
        isAvailable: editForm.isAvailable,
        canEditProfile: editForm.canEditProfile,
        isActive: editForm.isActive,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setActionError(json.error ?? "Failed to update instructor.");
      return;
    }
    setEditTarget(null);
    setActionSuccess("Instructor details updated.");
    await load();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setIssuedCreds(null);
    const res = await fetch("/api/admin/instructors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: createForm.fullName,
        email: createForm.email,
        phone: createForm.phone,
        instructorCode: createForm.instructorCode.trim() || undefined,
        password: createForm.generateTempPassword ? undefined : createForm.password,
        generateTempPassword: createForm.generateTempPassword,
        experienceYears: Number(createForm.experienceYears),
        licenceNumber: createForm.licenceNumber || undefined,
        vehicleCategories:
          createForm.vehicleCategories.length > 0 ? createForm.vehicleCategories : ["LMV"],
        specialisations: createForm.specialisations
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        bio: createForm.bio,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      credentials?: { userCode: string; email: string; temporaryPassword: string };
    };
    if (!res.ok) {
      setActionError(json.error ?? "Failed to create instructor.");
      return;
    }
    if (json.credentials) {
      setIssuedCreds({ title: `Created ${createForm.fullName}`, ...json.credentials });
    }
    setCreateOpen(false);
    await load();
  }

  async function toggleField(
    id: string,
    field: "isActive" | "isAvailable" | "canEditProfile",
    val: boolean
  ) {
    setActionError(null);
    const res = await fetch(`/api/admin/instructors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: val }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setActionError(json.error ?? "Update failed.");
      return;
    }
    await load();
  }

  async function resetPassword(inst: InstructorRow) {
    setActionError(null);
    setIssuedCreds(null);
    const res = await fetch(`/api/admin/users/${inst.user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ generateTempPassword: true }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      temporaryPassword?: string;
    };
    if (!res.ok || !json.temporaryPassword) {
      setActionError(json.error ?? "Failed to reset password.");
      return;
    }
    setIssuedCreds({
      title: `Password Reset (${inst.user.fullName})`,
      userCode: inst.instructorCode,
      email: inst.user.email,
      temporaryPassword: json.temporaryPassword,
    });
  }

  const filteredInstructors = instructors.filter((inst) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      inst.user.fullName.toLowerCase().includes(q) ||
      inst.instructorCode.toLowerCase().includes(q) ||
      inst.user.phone.toLowerCase().includes(q) ||
      inst.vehicleCategories.some((c) => c.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4" data-testid="mobile-admin-instructors">
      <MobilePageHeader
        title="Instructors"
        subtitle="Edit details, credentials, photos, and licence docs."
        action={
          <div className="space-y-2 w-full">
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setCreateOpen(true);
              }}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Add Instructor
            </button>
            <div className="relative w-full">
              <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
              <input
                type="search"
                placeholder="Search instructors..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 veena-input text-xs"
              />
            </div>
          </div>
        }
      />

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-3.5 py-2.5 text-xs font-semibold text-[#102B50]">
          {actionSuccess}
        </div>
      )}

      {issuedCreds && (
        <div className="veena-panel p-4 border-[#1E5BB8]/30 bg-[#E6F0FD]/80 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#102B50]">{issuedCreds.title}</span>
            <button type="button" onClick={() => setIssuedCreds(null)} className="text-[#4E607A]">
              Close
            </button>
          </div>
          <p className="font-mono text-[#102B50]">
            ID: {issuedCreds.userCode} • PW: <span className="text-[#1E5BB8]">{issuedCreds.temporaryPassword}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard
                ?.writeText(
                  `User ID: ${issuedCreds.userCode}\nEmail: ${issuedCreds.email}\nTemporary Password: ${issuedCreds.temporaryPassword}`
                )
                .then(() => setCopied(true))
                .catch(() => {});
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
          >
            <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
            {copied ? "Copied!" : "Copy Details"}
          </button>
        </div>
      )}

      {loading ? (
        <MiniProfileCardSkeleton count={2} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filteredInstructors.length === 0 ? (
        <EmptyState
          title="No Instructors Found"
          description={search.trim() ? "Adjust your search query." : "Tap Add Instructor above."}
        />
      ) : (
        <div className="space-y-4">
          {filteredInstructors.map((inst) => (
            <InstructorMiniProfileCard
              key={inst.id}
              instructor={inst}
              profileHref={`/instructors/${inst.id}?from=admin`}
              testId={`mobile-admin-instructor-card-${inst.id}`}
              footerSlot={
                <div className="veena-card p-3 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-[11px] bg-[#F0F5FC]/75 rounded-xl p-2">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#102B50]">
                      <input
                        type="checkbox"
                        checked={inst.isAvailable}
                        onChange={(e) => toggleField(inst.id, "isAvailable", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Available
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#102B50]">
                      <input
                        type="checkbox"
                        checked={inst.canEditProfile}
                        onChange={(e) => toggleField(inst.id, "canEditProfile", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Can Edit
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#102B50]">
                      <input
                        type="checkbox"
                        checked={inst.isActive}
                        onChange={(e) => toggleField(inst.id, "isActive", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Active
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(inst)}
                      className="min-h-[38px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocsTarget(inst)}
                      className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Photo/Docs
                    </button>
                    <button
                      type="button"
                      onClick={() => resetPassword(inst)}
                      className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#1E5BB8]" />
                      Reset PW
                    </button>
                  </div>
                </div>
              }
            />
          ))}
        </div>
      )}

      {/* Full Edit Instructor Sheet */}
      <MobileBottomSheet
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.user.fullName ?? ""}`}
        subtitle={editTarget?.instructorCode}
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <input
            required
            placeholder="Full Name"
            value={editForm.fullName}
            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            placeholder="Phone"
            value={editForm.phone}
            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="Experience (yrs)"
              value={editForm.experienceYears}
              onChange={(e) =>
                setEditForm({ ...editForm, experienceYears: Number(e.target.value) })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <input
              placeholder="Licence No."
              value={editForm.licenceNumber}
              onChange={(e) => setEditForm({ ...editForm, licenceNumber: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2.5 text-xs text-[#102B50]">
            {["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"].map((cat) => (
              <label key={cat} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editForm.vehicleCategories.includes(cat)}
                  onChange={() =>
                    setEditForm((prev) => ({
                      ...prev,
                      vehicleCategories: prev.vehicleCategories.includes(cat)
                        ? prev.vehicleCategories.filter((c) => c !== cat)
                        : [...prev.vehicleCategories, cat],
                    }))
                  }
                  className="accent-[#1E5BB8]"
                />
                {cat.replace("_", " ")}
              </label>
            ))}
          </div>
          <input
            placeholder="Specialisations (comma separated)"
            value={editForm.specialisations}
            onChange={(e) => setEditForm({ ...editForm, specialisations: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <textarea
            required
            rows={3}
            placeholder="Bio"
            value={editForm.bio}
            onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Save Instructor Changes
          </button>
        </form>
      </MobileBottomSheet>

      {/* Instructor Photo & Docs Sheet */}
      <MobileBottomSheet
        open={docsTarget !== null}
        onClose={() => setDocsTarget(null)}
        title={`Photo & Docs — ${docsTarget?.user.fullName ?? ""}`}
        subtitle={docsTarget?.instructorCode}
      >
        {docsTarget && (
          <div className="space-y-4">
            <MobilePhotoManager
              role="instructor"
              instructorId={docsTarget.id}
              fullName={docsTarget.user.fullName}
              avatarUrl={docsTarget.user.avatarUrl}
              onChanged={(nextUrl) => {
                setDocsTarget((prev) =>
                  prev ? { ...prev, user: { ...prev.user, avatarUrl: nextUrl } } : prev
                );
                setInstructors((prev) =>
                  prev.map((i) =>
                    i.id === docsTarget.id ? { ...i, user: { ...i.user, avatarUrl: nextUrl } } : i
                  )
                );
              }}
            />
            <MobileDocumentManager
              allowedCategories={["INSTRUCTOR_LICENCE", "OTHER"]}
              instructorId={docsTarget.id}
              title="Instructor Licence & Files"
            />
          </div>
        )}
      </MobileBottomSheet>

      {/* Create Instructor Sheet */}
      <MobileBottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Instructor"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            required
            placeholder="Full Name"
            value={createForm.fullName}
            onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={createForm.email}
            onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <input
            required
            placeholder="Phone"
            value={createForm.phone}
            onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              placeholder="Exp (Years)"
              value={createForm.experienceYears}
              onChange={(e) =>
                setCreateForm({ ...createForm, experienceYears: Number(e.target.value) })
              }
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
            <input
              placeholder="Licence No."
              value={createForm.licenceNumber}
              onChange={(e) => setCreateForm({ ...createForm, licenceNumber: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          </div>
          <input
            placeholder="Specialisations"
            value={createForm.specialisations}
            onChange={(e) => setCreateForm({ ...createForm, specialisations: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <textarea
            required
            minLength={10}
            rows={3}
            placeholder="Short biography (min 10 chars)..."
            value={createForm.bio}
            onChange={(e) => setCreateForm({ ...createForm, bio: e.target.value })}
            className="w-full px-3 py-2.5 veena-input text-sm"
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-[#102B50]">
            <input
              type="checkbox"
              checked={createForm.generateTempPassword}
              onChange={(e) =>
                setCreateForm({ ...createForm, generateTempPassword: e.target.checked })
              }
              className="accent-[#1E5BB8]"
            />
            Generate temporary password automatically
          </label>
          {!createForm.generateTempPassword && (
            <input
              type="text"
              required
              minLength={8}
              placeholder="Temporary password"
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              className="w-full px-3 py-2.5 veena-input text-sm"
            />
          )}
          <button type="submit" className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold">
            Create Instructor
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
