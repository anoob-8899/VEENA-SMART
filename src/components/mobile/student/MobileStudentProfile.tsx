"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, FileBadge2, Lock, ShieldCheck, User } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobileDocumentManager,
  MobilePageHeader,
  MobilePhotoManager,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";
import { StudentProfileModal } from "@/components/mobile/StudentProfileModal";
import { toDateInputValue } from "@/lib/portal/format";
import {
  buildStudentProfileCardData,
  type StudentProfileCardData,
} from "@/lib/portal/student-profile-card";

interface ProfileData {
  student: {
    id: string;
    studentCode: string;
    status: string;
    address?: string | null;
    dateOfBirth?: string | null;
    emergencyContact?: string | null;
    learnerLicenceNumber?: string | null;
    learnerLicenceExpiry?: string | null;
    drivingLicenceNumber?: string | null;
    drivingLicenceExpiry?: string | null;
    twoWheelerTestDate?: string | null;
    fourWheelerTestDate?: string | null;
    registrationDate: string;
    approvedAt?: string | null;
    rejectedReason?: string | null;
    user: { fullName: string; email: string; phone: string; avatarUrl?: string | null };
    course?: {
      name: string;
      code: string;
      feeAmount: number;
      vehicleCategory?: string | null;
      hPracticeSessions?: number;
      roadPracticeSessions?: number;
    } | null;
    assignedInstructor?: { user: { fullName: string; phone: string } } | null;
    bookings?: Array<{
      sessionType: string;
      scheduledDate: string;
      status: string;
      dailyStatus?: string | null;
    }>;
    profileCard?: StudentProfileCardData;
  };
}

type StudentProfileTab = "details" | "documents" | "security";

export function MobileStudentProfile() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [activeTab, setActiveTab] = useState<StudentProfileTab>("details");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editSection, setEditSection] = useState<"personal" | "licence" | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [learnerLicenceNumber, setLearnerLicenceNumber] = useState("");
  const [learnerLicenceExpiry, setLearnerLicenceExpiry] = useState("");
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState("");
  const [drivingLicenceExpiry, setDrivingLicenceExpiry] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const applyProfile = useCallback((json: ProfileData) => {
    setData(json);
    setPhone(json.student.user.phone ?? "");
    setAddress(json.student.address ?? "");
    setEmergencyContact(json.student.emergencyContact ?? "");
    setDateOfBirth(toDateInputValue(json.student.dateOfBirth));
    setLearnerLicenceNumber(json.student.learnerLicenceNumber ?? "");
    setLearnerLicenceExpiry(toDateInputValue(json.student.learnerLicenceExpiry));
    setDrivingLicenceNumber(json.student.drivingLicenceNumber ?? "");
    setDrivingLicenceExpiry(toDateInputValue(json.student.drivingLicenceExpiry));
  }, []);

  const fetchProfile = useCallback(async () => {
    const res = await fetch("/api/student/dashboard");
    if (!res.ok) throw new Error("Failed to load profile.");
    return (await res.json()) as ProfileData;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyProfile(await fetchProfile());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, [applyProfile, fetchProfile]);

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
  }, [applyProfile, fetchProfile]);

  async function handleSaveSection(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedMsg(null);
    try {
      const payload =
        editSection === "personal"
          ? {
              phone,
              address: address || null,
              emergencyContact: emergencyContact || null,
              dateOfBirth: dateOfBirth || null,
            }
          : {
              learnerLicenceNumber: learnerLicenceNumber || null,
              learnerLicenceExpiry: learnerLicenceExpiry || null,
              drivingLicenceNumber: drivingLicenceNumber || null,
              drivingLicenceExpiry: drivingLicenceExpiry || null,
            };

      const res = await fetch("/api/student/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSaveError(json.error ?? "Unable to save profile.");
        return;
      }
      setEditSection(null);
      setSavedMsg("Profile details updated.");
      await load();
    } catch {
      setSaveError("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  const profileCardData = useMemo<StudentProfileCardData | null>(() => {
    if (!data?.student) return null;
    const s = data.student;
    if (s.profileCard) {
      return {
        ...s.profileCard,
        fullName: s.user.fullName,
        avatarUrl: s.user.avatarUrl ?? null,
        location: s.address?.trim() || s.profileCard.location,
      };
    }
    return buildStudentProfileCardData({
      id: s.id,
      fullName: s.user.fullName,
      avatarUrl: s.user.avatarUrl,
      address: s.address,
      course: s.course,
      bookings: s.bookings,
      twoWheelerTestDate: s.twoWheelerTestDate,
      fourWheelerTestDate: s.fourWheelerTestDate,
    });
  }, [data]);

  if (loading) return <LoadingState label="Loading your profile..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const stu = data.student;

  return (
    <div className="space-y-4" data-testid="mobile-student-profile">
      <MobilePageHeader
        title="My Student Profile"
        subtitle={`${stu.studentCode} • Joined ${new Date(stu.registrationDate).toLocaleDateString()}`}
        badge={<StatusBadge status={stu.status} />}
      />

      {/* Phase 3.2B Cloudinary Photo Upload / Delete */}
      <MobilePhotoManager
        role="student"
        fullName={stu.user.fullName}
        avatarUrl={stu.user.avatarUrl}
        onProfileTap={() => setProfileModalOpen(true)}
        onChanged={(nextAvatarUrl) => {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  student: {
                    ...prev.student,
                    user: { ...prev.student.user, avatarUrl: nextAvatarUrl },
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
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "details", label: "Profile & Licences" },
          { key: "documents", label: "Uploaded Documents" },
          { key: "security", label: "Password & Security" },
        ]}
      />

      {activeTab === "details" && (
        <div className="space-y-4">
          {/* Registration & Office Assignment */}
          <div className="veena-panel p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102B50]">
                <ShieldCheck className="h-4 w-4 text-[#1E5BB8]" />
                Office Registration
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-[#4E607A]">
                <Lock className="h-3 w-3" /> Read-only
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/75 p-2.5">
                <p className="text-[11px] text-[#4E607A]">Course</p>
                <p className="font-semibold text-[#102B50] mt-0.5 truncate">
                  {stu.course ? stu.course.name : "Pending"}
                </p>
              </div>
              <div className="rounded-xl bg-white/75 p-2.5">
                <p className="text-[11px] text-[#4E607A]">Instructor</p>
                <p className="font-semibold text-[#102B50] mt-0.5 truncate">
                  {stu.assignedInstructor?.user.fullName ?? "Pending"}
                </p>
              </div>
            </div>
            {stu.rejectedReason && (
              <p className="rounded-xl bg-red-50/90 border border-red-200 p-2.5 text-xs text-[#B83B37]">
                Office Note: {stu.rejectedReason}
              </p>
            )}
          </div>

          {/* Personal Info Card */}
          <div className="veena-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50]">
                <User className="h-4 w-4 text-[#1E5BB8]" />
                Personal Information
              </span>
              <button
                type="button"
                onClick={() => {
                  setSaveError(null);
                  setEditSection("personal");
                }}
                className="px-3 py-1.5 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1 text-[#1E5BB8]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[#4E607A]">Phone</p>
                <p className="font-semibold text-[#102B50] mt-0.5">{stu.user.phone}</p>
              </div>
              <div>
                <p className="text-[#4E607A]">Emergency Contact</p>
                <p className="font-semibold text-[#102B50] mt-0.5">
                  {stu.emergencyContact || "Not set"}
                </p>
              </div>
              <div>
                <p className="text-[#4E607A]">Date of Birth</p>
                <p className="font-semibold text-[#102B50] mt-0.5">
                  {stu.dateOfBirth ? new Date(stu.dateOfBirth).toLocaleDateString() : "Not set"}
                </p>
              </div>
              <div>
                <p className="text-[#4E607A]">Email</p>
                <p className="font-semibold text-[#102B50] mt-0.5 truncate">{stu.user.email}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[#4E607A]">Address</p>
                <p className="font-semibold text-[#102B50] mt-0.5">
                  {stu.address || "Not provided"}
                </p>
              </div>
            </div>
          </div>

          {/* Licence Info Card */}
          <div className="veena-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#102B50]">
                <FileBadge2 className="h-4 w-4 text-[#1E5BB8]" />
                Licence Numbers
              </span>
              <button
                type="button"
                onClick={() => {
                  setSaveError(null);
                  setEditSection("licence");
                }}
                className="px-3 py-1.5 veena-btn-secondary text-xs font-semibold inline-flex items-center gap-1 text-[#1E5BB8]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#F0F5FC]/85 p-3">
                <p className="text-[#4E607A]">Learner&apos;s Licence (LL)</p>
                <p className="font-semibold text-[#102B50] mt-0.5">
                  {stu.learnerLicenceNumber || "Not recorded"}
                  {stu.learnerLicenceExpiry
                    ? ` • Valid till ${new Date(stu.learnerLicenceExpiry).toLocaleDateString()}`
                    : ""}
                </p>
              </div>
              <div className="rounded-xl bg-[#F0F5FC]/85 p-3">
                <p className="text-[#4E607A]">Driving Licence (DL)</p>
                <p className="font-semibold text-[#102B50] mt-0.5">
                  {stu.drivingLicenceNumber || "Not recorded"}
                  {stu.drivingLicenceExpiry
                    ? ` • Valid till ${new Date(stu.drivingLicenceExpiry).toLocaleDateString()}`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "documents" && (
        <MobileDocumentManager
          allowedCategories={["LEARNER_LICENCE", "DRIVING_LICENCE", "OTHER"]}
          title="My Licence & ID Documents"
        />
      )}

      {activeTab === "security" && <ChangePasswordCard />}

      {/* Mobile-Only Section Edit Sheet */}
      <MobileBottomSheet
        open={editSection !== null}
        onClose={() => setEditSection(null)}
        title={
          editSection === "personal"
            ? "Edit Personal Information"
            : "Edit Licence Details"
        }
        subtitle={stu.studentCode}
      >
        <form onSubmit={handleSaveSection} className="space-y-3.5">
          {saveError && (
            <div className="rounded-xl bg-red-50/90 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B83B37]">
              {saveError}
            </div>
          )}

          {editSection === "personal" ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Phone Number
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Emergency Contact
                </label>
                <input
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Parent / Guardian phone"
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Address
                </label>
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House name, locality, Changanassery"
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Learner&apos;s Licence (LL) Number
                </label>
                <input
                  value={learnerLicenceNumber}
                  onChange={(e) => setLearnerLicenceNumber(e.target.value)}
                  placeholder="e.g. KL33/LL/2026/001234"
                  className="w-full px-3.5 py-2.5 veena-input text-sm uppercase"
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
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Driving Licence (DL) Number
                </label>
                <input
                  value={drivingLicenceNumber}
                  onChange={(e) => setDrivingLicenceNumber(e.target.value)}
                  placeholder="e.g. KL33 20260012345"
                  className="w-full px-3.5 py-2.5 veena-input text-sm uppercase"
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
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </MobileBottomSheet>

      <StudentProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        profile={profileCardData}
      />
    </div>
  );
}
