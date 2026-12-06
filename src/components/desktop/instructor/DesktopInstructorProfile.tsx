"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Car, Mail, Phone, Users } from "lucide-react";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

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
    bookings: Array<unknown>;
    reviews: Array<{
      id: string;
      rating: number;
      comment: string;
      student: { user: { fullName: string } };
    }>;
  };
}

export function DesktopInstructorProfile() {
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [bio, setBio] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    const res = await fetch("/api/instructor/dashboard");
    if (!res.ok) throw new Error("Failed to load profile.");
    return (await res.json()) as ProfilePayload;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchProfile();
      setData(json);
      setBio(json.instructor.bio);
      setIsAvailable(json.instructor.isAvailable);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [fetchProfile]);

  useEffect(() => {
    let active = true;
    fetchProfile()
      .then((json) => {
        if (active) {
          setData(json);
          setBio(json.instructor.bio);
          setIsAvailable(json.instructor.isAvailable);
          setError(null);
        }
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
  }, [fetchProfile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSaved(false);
    const res = await fetch("/api/instructor/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bio, isAvailable }),
    });
    if (res.ok) {
      setSaved(true);
      load();
    }
  }

  if (loading) return <LoadingState label="Loading Instructor Profile..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const inst = data.instructor;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-light text-[#102B50]">My Instructor Profile</h1>
        <StatusBadge status={inst.isAvailable ? "AVAILABLE" : "IN_TRAINING"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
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
              studentCount: inst.students.length,
              sessionCount: inst.bookings.length,
            }}
          />

          <div className="veena-card p-5 space-y-3 text-xs">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
              Contact & Credentials
            </h2>
            <div className="flex items-center gap-2 text-[#102B50]">
              <Mail className="h-4 w-4 text-[#1E5BB8]" />
              <span>{inst.user.email}</span>
            </div>
            <div className="flex items-center gap-2 text-[#102B50]">
              <Phone className="h-4 w-4 text-[#1E5BB8]" />
              <span>{inst.user.phone}</span>
            </div>
            {inst.licenceNumber && (
              <p className="text-[#4E607A]">Licence: {inst.licenceNumber}</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-5">
          <form onSubmit={handleSave} className="veena-card p-6 space-y-4">
            <h2 className="text-base font-medium text-[#102B50]">Availability & Bio</h2>
            {!inst.canEditProfile && (
              <p className="text-xs text-[#9B6B16] bg-amber-50/85 border border-amber-200/70 p-3 rounded-xl">
                Profile editing is currently locked by the Administrator.
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Biography</label>
              <textarea
                rows={4}
                disabled={!inst.canEditProfile}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2.5 veena-input text-sm disabled:opacity-65"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] cursor-pointer">
              <input
                type="checkbox"
                disabled={!inst.canEditProfile}
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="accent-[#1E5BB8]"
              />
              Available for training sessions
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={!inst.canEditProfile}
                className="px-5 py-2.5 veena-btn-primary text-xs font-semibold disabled:opacity-50"
              >
                Update Profile
              </button>
              {saved && <span className="text-xs font-semibold text-[#1E5BB8]">Saved.</span>}
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="veena-card p-5 space-y-3">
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
                    className="rounded-xl bg-[#F0F5FC]/85 border border-white/80 p-3 flex items-center justify-between gap-2 text-xs"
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

            <div className="veena-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#102B50]">
                  Assigned Students ({inst.students.length})
                </h2>
                <Users className="h-4 w-4 text-[#1E5BB8]" />
              </div>
              {inst.students.length === 0 ? (
                <p className="text-xs text-[#4E607A]">No students assigned.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {inst.students.map((s) => (
                    <Link
                      key={s.id}
                      href={`/instructor/students/${s.id}`}
                      className="rounded-xl bg-[#F0F5FC]/85 border border-white/80 p-2.5 flex items-center justify-between text-xs hover:bg-white transition"
                    >
                      <span className="font-semibold text-[#102B50]">{s.user.fullName}</span>
                      <StatusBadge status={s.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="veena-card p-6 space-y-3">
            <h2 className="text-base font-medium text-[#102B50]">
              Student Reviews ({inst.reviews.length})
            </h2>
            {inst.reviews.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No reviews yet.</p>
            ) : (
              inst.reviews.map((r) => (
                <div key={r.id} className="rounded-2xl bg-white/55 border border-white/80 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#102B50]">{r.student.user.fullName}</span>
                    <span className="font-semibold text-[#C48A20]">{r.rating} / 5</span>
                  </div>
                  <p className="text-[#4E607A]">{r.comment}</p>
                </div>
              ))
            )}
          </div>

          <ChangePasswordCard />
        </div>
      </div>
    </div>
  );
}
