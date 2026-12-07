"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Search } from "lucide-react";
import { MiniProfileCardSkeleton } from "@/components/profile/MiniProfileCard";
import { InstructorMiniProfileCard } from "@/components/profile/InstructorMiniProfileCard";
import { EmptyState, ErrorState } from "@/components/ui/CommonStates";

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

export function DesktopAdminInstructors() {
  const [instructors, setInstructors] = useState<InstructorRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedCreds, setIssuedCreds] = useState<{
    title: string;
    userCode: string;
    email: string;
    temporaryPassword: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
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

  async function fetchInstructors() {
    const res = await fetch("/api/admin/instructors");
    if (!res.ok) throw new Error("Failed to fetch instructors.");
    const data = (await res.json()) as { instructors: InstructorRow[] };
    return data.instructors;
  }

  async function load() {
    setLoading(true);
    try {
      setInstructors(await fetchInstructors());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchInstructors()
      .then((data) => {
        if (active) setInstructors(data);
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setIssuedCreds(null);
    setCopied(false);

    const res = await fetch("/api/admin/instructors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        instructorCode: form.instructorCode.trim() || undefined,
        password: form.generateTempPassword ? undefined : form.password,
        generateTempPassword: form.generateTempPassword,
        experienceYears: Number(form.experienceYears),
        licenceNumber: form.licenceNumber || undefined,
        vehicleCategories: form.vehicleCategories.length > 0 ? form.vehicleCategories : ["LMV"],
        specialisations: form.specialisations
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        bio: form.bio,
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
      setIssuedCreds({
        title: `Instructor Account Created (${form.fullName})`,
        ...json.credentials,
      });
    }
    setShowAdd(false);
    setForm({
      fullName: "",
      email: "",
      phone: "",
      instructorCode: "",
      password: "",
      generateTempPassword: true,
      experienceYears: 5,
      licenceNumber: "",
      vehicleCategories: ["LMV"],
      specialisations: "H-Track Precision, Road Driving",
      bio: "",
    });
    load();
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
      setActionError(json.error ?? "Failed to update instructor.");
      return;
    }
    load();
  }

  async function resetInstructorPassword(inst: InstructorRow) {
    setActionError(null);
    setIssuedCreds(null);
    setCopied(false);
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
      setActionError(json.error ?? "Failed to reset instructor password.");
      return;
    }
    setIssuedCreds({
      title: `Password Reset (${inst.user.fullName})`,
      userCode: inst.instructorCode,
      email: inst.user.email,
      temporaryPassword: json.temporaryPassword,
    });
  }

  function toggleCategory(cat: string) {
    setForm((prev) => ({
      ...prev,
      vehicleCategories: prev.vehicleCategories.includes(cat)
        ? prev.vehicleCategories.filter((c) => c !== cat)
        : [...prev.vehicleCategories, cat],
    }));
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Instructor Management</h1>
          <p className="text-sm text-[#4E607A]">
            Create and manage driving instructors, credentials, availability, and profile permissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-[#7C8CA3] absolute left-3 top-2.5" />
            <input
              type="search"
              placeholder="Search instructors..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 veena-input text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Add Instructor
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl bg-red-50/90 border border-red-200 px-4 py-3 text-xs font-semibold text-[#B83B37]">
          {actionError}
        </div>
      )}

      {issuedCreds && (
        <div className="veena-panel p-5 border-[#1E5BB8]/30 bg-[#E6F0FD]/75 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#1E5BB8]" />
              <h2 className="text-sm font-semibold text-[#102B50]">{issuedCreds.title}</h2>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCreds(null)}
              className="text-xs text-[#4E607A] hover:text-[#102B50]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Instructor User ID</p>
              <p className="font-mono font-semibold text-[#102B50] mt-0.5">{issuedCreds.userCode}</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Email</p>
              <p className="font-semibold text-[#102B50] mt-0.5 truncate">{issuedCreds.email}</p>
            </div>
            <div className="rounded-xl bg-white/85 border border-white p-3">
              <p className="text-[#4E607A]">Temporary Password (Shown Once)</p>
              <p className="font-mono font-semibold text-[#1E5BB8] mt-0.5">
                {issuedCreds.temporaryPassword}
              </p>
            </div>
          </div>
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold"
          >
            <Copy className="h-3.5 w-3.5 text-[#1E5BB8]" />
            {copied ? "Copied!" : "Copy Login Details"}
          </button>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="veena-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              placeholder="Full Name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
            <input
              required
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
            <input
              placeholder="Instructor ID (Optional)"
              value={form.instructorCode}
              onChange={(e) => setForm({ ...form, instructorCode: e.target.value.toUpperCase() })}
              className="px-3 py-2 veena-input text-sm uppercase"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="number"
              min={0}
              placeholder="Experience (Years)"
              value={form.experienceYears}
              onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
              className="px-3 py-2 veena-input text-sm"
            />
            <input
              placeholder="Licence Number"
              value={form.licenceNumber}
              onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
            <input
              placeholder="Specialisations (comma separated)"
              value={form.specialisations}
              onChange={(e) => setForm({ ...form, specialisations: e.target.value })}
              className="px-3 py-2 veena-input text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#102B50]">
            <span className="font-semibold">Vehicle Categories:</span>
            {["LMV", "TWO_WHEELER", "HEAVY", "LMV_MCWG"].map((cat) => (
              <label key={cat} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.vehicleCategories.includes(cat)}
                  onChange={() => toggleCategory(cat)}
                  className="accent-[#1E5BB8]"
                />
                {cat.replace("_", " ")}
              </label>
            ))}
          </div>
          <textarea
            required
            minLength={10}
            placeholder="Short biography (min 10 chars)..."
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full px-3 py-2 veena-input text-sm"
          />
          <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-3.5 space-y-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] cursor-pointer">
              <input
                type="checkbox"
                checked={form.generateTempPassword}
                onChange={(e) => setForm({ ...form, generateTempPassword: e.target.checked })}
                className="accent-[#1E5BB8]"
              />
              Generate secure temporary password automatically
            </label>
            {!form.generateTempPassword && (
              <input
                type="text"
                required={!form.generateTempPassword}
                minLength={8}
                placeholder="Temporary password (min 8 chars, letters + numbers)"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="block w-full sm:max-w-xs px-3 py-2 veena-input text-sm"
              />
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2 veena-btn-primary text-xs font-semibold"
          >
            Create Instructor
          </button>
        </form>
      )}

      {loading ? (
        <MiniProfileCardSkeleton count={2} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filteredInstructors.length === 0 ? (
        <EmptyState
          title="No Instructors Found"
          description={
            search.trim()
              ? "No instructors match your search criteria."
              : "Add your first driving instructor above."
          }
        />
      ) : (
        <div className="space-y-5 max-w-[820px]" data-testid="admin-instructors-card-list">
          {filteredInstructors.map((inst) => (
            <InstructorMiniProfileCard
              key={inst.id}
              instructor={inst}
              profileHref={`/instructors/${inst.id}?from=admin`}
              testId={`admin-instructor-card-${inst.id}`}
              footerSlot={
                <div className="veena-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#102B50]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="font-semibold text-[#4E607A]">{inst.instructorCode}</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inst.isAvailable}
                        onChange={(e) => toggleField(inst.id, "isAvailable", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Available
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inst.canEditProfile}
                        onChange={(e) => toggleField(inst.id, "canEditProfile", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Can Edit Bio
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inst.isActive}
                        onChange={(e) => toggleField(inst.id, "isActive", e.target.checked)}
                        className="accent-[#1E5BB8]"
                      />
                      Active
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => resetInstructorPassword(inst)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full veena-btn-secondary text-[11px] font-semibold text-[#1E5BB8]"
                  >
                    <KeyRound className="h-3 w-3" />
                    Reset Password
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
