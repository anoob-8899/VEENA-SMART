"use client";

import { useEffect, useState } from "react";
import { Camera, FileBadge2, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface ProfileData {
  student: {
    studentCode: string;
    status: string;
    address?: string | null;
    dateOfBirth?: string | null;
    emergencyContact?: string | null;
    learnerLicenceNumber?: string | null;
    learnerLicenceExpiry?: string | null;
    drivingLicenceNumber?: string | null;
    drivingLicenceExpiry?: string | null;
    registrationDate: string;
    approvedAt?: string | null;
    rejectedReason?: string | null;
    user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
    course?: { name: string; code: string; feeAmount: number } | null;
    assignedInstructor?: { user: { fullName: string; phone: string } } | null;
  };
}

export function DesktopStudentProfile() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [learnerLicenceNumber, setLearnerLicenceNumber] = useState("");
  const [learnerLicenceExpiry, setLearnerLicenceExpiry] = useState("");
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState("");
  const [drivingLicenceExpiry, setDrivingLicenceExpiry] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function applyProfile(json: ProfileData) {
    setData(json);
    setPhone(json.student.user.phone ?? "");
    setAddress(json.student.address ?? "");
    setEmergencyContact(json.student.emergencyContact ?? "");
    setDateOfBirth(json.student.dateOfBirth ? json.student.dateOfBirth.slice(0, 10) : "");
    setLearnerLicenceNumber(json.student.learnerLicenceNumber ?? "");
    setLearnerLicenceExpiry(
      json.student.learnerLicenceExpiry ? json.student.learnerLicenceExpiry.slice(0, 10) : ""
    );
    setDrivingLicenceNumber(json.student.drivingLicenceNumber ?? "");
    setDrivingLicenceExpiry(
      json.student.drivingLicenceExpiry ? json.student.drivingLicenceExpiry.slice(0, 10) : ""
    );
    setAvatarUrl(json.student.user.avatarUrl ?? "");
  }

  async function fetchProfile() {
    const res = await fetch("/api/student/dashboard");
    if (!res.ok) throw new Error("Failed to load profile.");
    return (await res.json()) as ProfileData;
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      applyProfile(await fetchProfile());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchProfile()
      .then((json) => {
        if (!cancelled) applyProfile(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("Please select a PNG, JPG, or WebP image file.");
      return;
    }
    if (file.size > 400 * 1024) {
      setSaveError("Profile photo must be smaller than 400 KB.");
      return;
    }
    setSaveError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    try {
      const res = await fetch("/api/student/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          address: address || null,
          emergencyContact: emergencyContact || null,
          dateOfBirth: dateOfBirth || null,
          learnerLicenceNumber: learnerLicenceNumber || null,
          learnerLicenceExpiry: learnerLicenceExpiry || null,
          drivingLicenceNumber: drivingLicenceNumber || null,
          drivingLicenceExpiry: drivingLicenceExpiry || null,
          avatarUrl: avatarUrl || null,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSaveError(json.error ?? "Unable to save profile.");
        return;
      }
      setSaved(true);
      await load();
    } catch {
      setSaveError("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const stu = data.student;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">My Student Profile</h1>
          <p className="text-sm text-[#4E607A]">
            {stu.studentCode} • Registered {new Date(stu.registrationDate).toLocaleDateString()}
          </p>
        </div>
        <StatusBadge status={stu.status} />
      </div>

      {/* Registration & Account Status (Read-Only) */}
      <div className="veena-panel p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1E5BB8]" />
            <h2 className="text-sm font-semibold text-[#102B50]">
              Registration & Account Status
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#4E607A]">
            <Lock className="h-3 w-3" />
            Managed by Veena Driving School Office
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-white/60 border border-white/80 p-3">
            <p className="text-[#4E607A]">Student Code</p>
            <p className="font-semibold text-[#102B50] mt-0.5">{stu.studentCode}</p>
          </div>
          <div className="rounded-xl bg-white/60 border border-white/80 p-3">
            <p className="text-[#4E607A]">Enrolled Course</p>
            <p className="font-semibold text-[#102B50] mt-0.5">
              {stu.course ? `${stu.course.name} (${stu.course.code})` : "Pending assignment"}
            </p>
          </div>
          <div className="rounded-xl bg-white/60 border border-white/80 p-3">
            <p className="text-[#4E607A]">Assigned Instructor</p>
            <p className="font-semibold text-[#102B50] mt-0.5">
              {stu.assignedInstructor?.user.fullName ?? "Pending assignment"}
            </p>
          </div>
          <div className="rounded-xl bg-white/60 border border-white/80 p-3">
            <p className="text-[#4E607A]">Approval Date</p>
            <p className="font-semibold text-[#102B50] mt-0.5">
              {stu.approvedAt ? new Date(stu.approvedAt).toLocaleDateString() : "Awaiting approval"}
            </p>
          </div>
        </div>

        {stu.rejectedReason && (
          <div className="rounded-xl bg-red-50/80 border border-red-200/80 p-3 text-xs text-[#B83B37]">
            <span className="font-semibold">Office Note: </span>
            {stu.rejectedReason}
          </div>
        )}
      </div>

      {/* Editable Personal & Licence Form */}
      <form onSubmit={save} className="veena-card p-6 space-y-6">
        {/* Profile Photo */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-[#102B50]/[0.06]">
          <div className="h-20 w-20 rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/25 flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={stu.user.fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="text-2xl font-semibold text-[#102B50]">
                {stu.user.fullName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#102B50]">Profile Photo</h3>
            <p className="text-xs text-[#4E607A]">
              Upload a passport-style photo (PNG/JPG/WebP, max 400 KB).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold cursor-pointer">
                <Camera className="h-3.5 w-3.5 text-[#1E5BB8]" />
                Choose Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl("")}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200/80 bg-white/75 text-xs font-semibold text-[#C84B47] hover:bg-red-50 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[#102B50]">Personal Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-[#4E607A] mb-1">Full Name (Read-only)</label>
              <input
                disabled
                value={stu.user.fullName}
                className="w-full px-3.5 py-2.5 veena-input opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4E607A] mb-1">Email (Read-only)</label>
              <input
                disabled
                value={stu.user.email}
                className="w-full px-3.5 py-2.5 veena-input opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone Number</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Emergency Contact</label>
              <input
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Parent / Guardian phone"
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Date of Birth</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House name, locality, Changanassery"
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
          </div>
        </div>

        {/* Driving Licence & Learner Licence Details */}
        <div className="space-y-4 pt-4 border-t border-[#102B50]/[0.06]">
          <div className="flex items-center gap-2">
            <FileBadge2 className="h-4 w-4 text-[#1E5BB8]" />
            <h3 className="text-sm font-semibold text-[#102B50]">
              Learner&apos;s &amp; Driving Licence Details
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Learner&apos;s Licence (LL) Number
              </label>
              <input
                value={learnerLicenceNumber}
                onChange={(e) => setLearnerLicenceNumber(e.target.value)}
                placeholder="e.g. KL33/LL/2026/001234"
                className="w-full px-3.5 py-2.5 veena-input uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Learner&apos;s Licence Valid Until
              </label>
              <input
                type="date"
                value={learnerLicenceExpiry}
                onChange={(e) => setLearnerLicenceExpiry(e.target.value)}
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Driving Licence (DL) Number (if applicable)
              </label>
              <input
                value={drivingLicenceNumber}
                onChange={(e) => setDrivingLicenceNumber(e.target.value)}
                placeholder="e.g. KL33 20260012345"
                className="w-full px-3.5 py-2.5 veena-input uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Driving Licence Valid Until
              </label>
              <input
                type="date"
                value={drivingLicenceExpiry}
                onChange={(e) => setDrivingLicenceExpiry(e.target.value)}
                className="w-full px-3.5 py-2.5 veena-input"
              />
            </div>
          </div>
        </div>

        {saveError && (
          <div className="rounded-xl bg-red-50/85 border border-red-200/80 px-4 py-2.5 text-xs font-semibold text-[#B83B37]">
            {saveError}
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
          {saved && (
            <span className="text-xs font-semibold text-[#1E5BB8]">
              Profile and licence details updated.
            </span>
          )}
        </div>
      </form>

      <ChangePasswordCard />
    </div>
  );
}
