"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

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
  user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
  _count: { students: number; bookings: number };
}

export default function AdminInstructorsPage() {
  const [instructors, setInstructors] = useState<InstructorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    experienceYears: 5,
    licenceNumber: "",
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
    const res = await fetch("/api/admin/instructors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        experienceYears: Number(form.experienceYears),
        specialisations: form.specialisations.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      load();
    }
  }

  async function toggleField(id: string, field: "isActive" | "isAvailable" | "canEditProfile", val: boolean) {
    await fetch(`/api/admin/instructors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: val }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Instructor Management</h1>
          <p className="text-sm text-[#4E607A]">
            Manage driving instructors, specialisations, availability, and profile permissions.
          </p>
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

      {showAdd && (
        <form onSubmit={handleCreate} className="veena-card p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <textarea
            required
            placeholder="Short biography..."
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full px-3 py-2 veena-input text-sm"
          />
          <button
            type="submit"
            className="px-5 py-2 veena-btn-primary text-xs font-semibold"
          >
            Create Instructor
          </button>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : instructors.length === 0 ? (
        <EmptyState title="No Instructors" description="Add your first driving instructor above." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {instructors.map((inst) => (
            <div key={inst.id} className="space-y-2">
              <InstructorCard
                instructor={{
                  id: inst.id,
                  instructorCode: inst.instructorCode,
                  fullName: inst.user.fullName,
                  avatarUrl: inst.user.avatarUrl,
                  experienceYears: inst.experienceYears,
                  vehicleCategories: inst.vehicleCategories,
                  specialisations: inst.specialisations,
                  bio: inst.bio,
                  ratingAverage: inst.ratingAverage,
                  reviewCount: inst.reviewCount,
                  studentCount: inst._count.students,
                  sessionCount: inst._count.bookings,
                }}
              />
              <div className="veena-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#102B50]">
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
