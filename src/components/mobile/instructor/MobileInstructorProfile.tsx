"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Car, Edit3, Lock, Mail, Phone, Users } from "lucide-react";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobileDocumentManager,
  MobilePageHeader,
  MobilePhotoManager,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";

interface ProfilePayload {
  instructor: {
    id: string;
    instructorCode: string;
    experienceYears: number;
    licenceNumber?: string | null;
    vehicleCategories: string[];
    specialisations: string[];
    bio: string;
    isAvailable: boolean;
    canEditProfile: boolean;
    ratingAverage: number;
    reviewCount: number;
    user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
    vehicles: Array<{ id: string; registrationNumber: string; makeModel: string; status: string }>;
    students: Array<{ id: string; studentCode: string; status: string; user: { fullName: string } }>;
    reviews: Array<{
      id: string;
      rating: number;
      comment: string;
      student: { user: { fullName: string } };
    }>;
  };
}

type ProfileTab = "profile" | "documents" | "assignments" | "security";

export function MobileInstructorProfile() {
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [tab, setTab] = useState<ProfileTab>("profile");
  const [editOpen, setEditOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    const res = await fetch("/api/instructor/dashboard");
    if (!res.ok) throw new Error("Failed to load profile.");
    return (await res.json()) as ProfilePayload;
  }, []);

  const applyData = useCallback((json: ProfilePayload) => {
    setData(json);
    setPhone(json.instructor.user.phone ?? "");
    setBio(json.instructor.bio ?? "");
    setIsAvailable(json.instructor.isAvailable);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyData(await fetchProfile());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [applyData, fetchProfile]);

  useEffect(() => {
    let active = true;
    fetchProfile()
      .then((json) => {
        if (active) applyData(json);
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
  }, [applyData, fetchProfile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.instructor.canEditProfile) return;
    setSaving(true);
    setSaveError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/instructor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, bio, isAvailable }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSaveError(json.error ?? "Unable to update profile.");
        return;
      }
      setEditOpen(false);
      setSavedMsg("Instructor profile updated.");
      await load();
    } catch {
      setSaveError("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading Instructor Profile..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const inst = data.instructor;

  return (
    <div className="space-y-4" data-testid="mobile-instructor-profile">
      <MobilePageHeader
        title="My Instructor Profile"
        subtitle={`${inst.instructorCode} • ${inst.experienceYears} yrs • ★ ${inst.ratingAverage.toFixed(1)} (${inst.reviewCount})`}
        badge={<StatusBadge status={inst.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />}
      />

      {/* Phase 3.2B Photo Manager (Strictly respects canEditProfile) */}
      <MobilePhotoManager
        role="instructor"
        fullName={inst.user.fullName}
        avatarUrl={inst.user.avatarUrl}
        disabled={!inst.canEditProfile}
        disabledReason="Profile editing is locked by the school administrator."
        onChanged={(nextUrl) => {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  instructor: {
                    ...prev.instructor,
                    user: { ...prev.instructor.user, avatarUrl: nextUrl },
                  },
                }
              : prev
          );
        }}
      />

      {savedMsg && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-4 py-2.5 text-xs font-semibold text-[#102B50]">
          {savedMsg}
        </div>
      )}

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "profile", label: "Profile & Bio" },
          { key: "documents", label: "Licence Docs" },
          { key: "assignments", label: "Vehicles & Students" },
          { key: "security", label: "Security" },
        ]}
      />

      {tab === "profile" && (
        <div className="space-y-4">
          <div className="veena-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#102B50]">Details &amp; Availability</h2>
              {inst.canEditProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setSaveError(null);
                    setEditOpen(true);
                  }}
                  className="px-3 py-1.5 veena-btn-primary text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9B6B16]">
                  <Lock className="h-3.5 w-3.5" /> Locked
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#102B50]">
                <Mail className="h-4 w-4 text-[#1E5BB8]" />
                <span>{inst.user.email}</span>
              </div>
              <div className="flex items-center gap-2 text-[#102B50]">
                <Phone className="h-4 w-4 text-[#1E5BB8]" />
                <span>{inst.user.phone}</span>
              </div>
              {inst.licenceNumber && (
                <p className="text-[#4E607A]">Licence No: {inst.licenceNumber}</p>
              )}
            </div>

            <div className="rounded-2xl bg-[#F0F5FC]/85 p-3 text-xs text-[#4E607A] leading-relaxed">
              {inst.bio}
            </div>

            {inst.specialisations.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {inst.specialisations.map((s) => (
                  <span
                    key={s}
                    className="px-2.5 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-[11px] font-semibold"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="veena-card p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-[#102B50]">
              Student Reviews ({inst.reviews.length})
            </h2>
            {inst.reviews.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No reviews yet.</p>
            ) : (
              inst.reviews.map((r) => (
                <div key={r.id} className="rounded-xl bg-white/80 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#102B50]">
                    <span>{r.student.user.fullName}</span>
                    <span className="text-[#C48A20]">{r.rating} / 5</span>
                  </div>
                  <p className="text-[#4E607A]">{r.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "documents" && (
        <MobileDocumentManager
          allowedCategories={["INSTRUCTOR_LICENCE", "OTHER"]}
          readOnly={!inst.canEditProfile}
          disabledReason={
            !inst.canEditProfile
              ? "Document upload & deletion is disabled while profile editing is locked by Admin."
              : undefined
          }
          title="Instructor Licence & Credentials"
        />
      )}

      {tab === "assignments" && (
        <div className="space-y-4">
          <div className="veena-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#102B50]">Assigned Vehicles</h2>
              <Car className="h-4 w-4 text-[#1E5BB8]" />
            </div>
            {inst.vehicles.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No vehicles assigned.</p>
            ) : (
              inst.vehicles.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl bg-[#F0F5FC]/85 p-3 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#102B50]">{v.registrationNumber}</p>
                    <p className="text-[11px] text-[#4E607A]">{v.makeModel}</p>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))
            )}
          </div>

          <div className="veena-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#102B50]">
                Assigned Students ({inst.students.length})
              </h2>
              <Users className="h-4 w-4 text-[#1E5BB8]" />
            </div>
            {inst.students.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No students assigned.</p>
            ) : (
              inst.students.map((s) => (
                <Link
                  key={s.id}
                  href={`/instructor/students/${s.id}`}
                  className="rounded-xl bg-[#F0F5FC]/85 p-3 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[#102B50]">{s.user.fullName}</span>
                  <StatusBadge status={s.status} />
                </Link>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "security" && <ChangePasswordCard />}

      {/* Mobile Edit Sheet */}
      <MobileBottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Instructor Profile"
        subtitle={inst.instructorCode}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {saveError && (
            <div className="rounded-xl bg-red-50/90 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
              {saveError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone Number</label>
            <input
              required
              minLength={8}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 veena-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Biography (min 10 chars)
            </label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 veena-input text-sm"
            />
          </div>
          <label className="flex items-center gap-2.5 text-xs font-semibold text-[#102B50] py-1">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="accent-[#1E5BB8] h-4 w-4"
            />
            Available for training sessions
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
