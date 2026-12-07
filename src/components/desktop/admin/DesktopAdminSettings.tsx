"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Save, Shield, Users } from "lucide-react";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface IntegrationHealth {
  database: string;
  integrations?: {
    gpsTracker: { mode: string; providerName: string; missingConfig: string[] };
    notifications: { emailConfigured: boolean; whatsappConfigured: boolean };
    payments: { onlineGatewayConfigured: boolean; missingConfig: string[] };
  };
}

interface SystemUserRow {
  id: string;
  email: string;
  userCode?: string | null;
  phone: string;
  fullName: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  studentProfile?: { id: string; studentCode: string; status: string } | null;
  instructorProfile?: { id: string; instructorCode: string; isActive: boolean } | null;
}

interface ResetRequestRow {
  id: string;
  submittedId: string;
  phone: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    userCode?: string | null;
    role: string;
    studentProfile?: { studentCode: string } | null;
    instructorProfile?: { instructorCode: string } | null;
  };
}

const DEFAULT_SETTINGS: Record<string, string> = {
  school_name: "Veena Driving School",
  school_location: "Changanassery, Kerala, India",
  school_phone: "",
  school_email: "",
  school_address: "",
  school_hours: "",
  h_practice_capacity: "1",
  road_practice_capacity: "3",
  h_practice_fee: "500",
  road_practice_fee: "600",
  guest_reservation_hold_minutes: "30",
  default_registration_fee: "12500",
  voucher_min_threshold: "15000",
  voucher_discount_amount: "1000",
};

export function DesktopAdminSettings() {
  const [settings, setSettings] = useState<Record<string, string>>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<IntegrationHealth | null>(null);
  const [users, setUsers] = useState<SystemUserRow[]>([]);
  const [resetRequests, setResetRequests] = useState<ResetRequestRow[]>([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [adminForm, setAdminForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    userCode: "",
    password: "",
    generateTempPassword: true,
  });
  const [userActionError, setUserActionError] = useState<string | null>(null);
  const [issuedCreds, setIssuedCreds] = useState<{
    label: string;
    userCode: string;
    email: string;
    temporaryPassword: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchSettingsData = useCallback(async () => {
    const [sRes, hRes, uRes] = await Promise.all([
      fetch("/api/admin/settings"),
      fetch("/api/health"),
      fetch("/api/admin/users"),
    ]);
    if (!sRes.ok) {
      throw new Error("Failed to load school settings.");
    }
    const sJson = (await sRes.json()) as { settings: Array<{ key: string; value: string }> };
    const map: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const item of sJson.settings) {
      map[item.key] = item.value;
    }
    const healthJson = hRes.ok ? ((await hRes.json()) as IntegrationHealth) : null;
    const usersJson = uRes.ok
      ? ((await uRes.json()) as { users: SystemUserRow[]; resetRequests: ResetRequestRow[] })
      : { users: [], resetRequests: [] };
    return {
      map,
      healthJson,
      users: usersJson.users ?? [],
      resetRequests: usersJson.resetRequests ?? [],
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSettingsData();
      setSettings(res.map);
      setHealth(res.healthJson);
      setUsers(res.users);
      setResetRequests(res.resetRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading settings");
    } finally {
      setLoading(false);
    }
  }, [fetchSettingsData]);

  useEffect(() => {
    let active = true;
    fetchSettingsData()
      .then((res) => {
        if (active) {
          setSettings(res.map);
          setHealth(res.healthJson);
          setUsers(res.users);
          setResetRequests(res.resetRequests);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Error loading settings");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSettingsData]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(errJson.error ?? "Failed to save settings.");
      } else {
        setSaved(true);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setUserActionError(null);
    setIssuedCreds(null);
    setCopied(false);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: adminForm.fullName,
        email: adminForm.email,
        phone: adminForm.phone,
        userCode: adminForm.userCode.trim() || undefined,
        password: adminForm.generateTempPassword ? undefined : adminForm.password,
        generateTempPassword: adminForm.generateTempPassword,
        role: "ADMIN",
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      credentials?: { userCode: string; email: string; temporaryPassword: string };
    };
    if (!res.ok) {
      setUserActionError(json.error ?? "Failed to create admin account.");
      return;
    }
    if (json.credentials) {
      setIssuedCreds({
        label: `Admin Account Created (${adminForm.fullName})`,
        ...json.credentials,
      });
    }
    setShowAddAdmin(false);
    setAdminForm({
      fullName: "",
      email: "",
      phone: "",
      userCode: "",
      password: "",
      generateTempPassword: true,
    });
    load();
  }

  async function toggleUserActive(user: SystemUserRow) {
    setUserActionError(null);
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setUserActionError(json.error ?? "Unable to update account status.");
      return;
    }
    load();
  }

  async function resetUserPassword(user: {
    id: string;
    fullName: string;
    email: string;
    userCode?: string | null;
    studentProfile?: { studentCode: string } | null;
    instructorProfile?: { instructorCode: string } | null;
  }) {
    setUserActionError(null);
    setIssuedCreds(null);
    setCopied(false);
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ generateTempPassword: true }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      temporaryPassword?: string;
    };
    if (!res.ok || !json.temporaryPassword) {
      setUserActionError(json.error ?? "Failed to reset password.");
      return;
    }
    const displayCode =
      user.userCode ??
      user.studentProfile?.studentCode ??
      user.instructorProfile?.instructorCode ??
      user.email;
    setIssuedCreds({
      label: `Password Reset (${user.fullName})`,
      userCode: displayCode,
      email: user.email,
      temporaryPassword: json.temporaryPassword,
    });
    load();
  }

  async function dismissResetRequest(userId: string) {
    setUserActionError(null);
    await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dismissResetRequests: true }),
    });
    load();
  }

  if (loading) return <LoadingState label="Loading School Settings..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const visibleUsers = roleFilter ? users.filter((u) => u.role === roleFilter) : users;

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">System Administration &amp; Settings</h1>
        <p className="text-sm text-[#4E607A]">
          Configure school policies, capacities, user accounts, password reset requests, and security.
        </p>
      </div>

      {/* School & Session Settings */}
      <form onSubmit={handleSave} className="veena-card p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#7C8CA3]">
            School &amp; Practice Capacity
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">School Name</label>
              <input
                value={settings.school_name ?? ""}
                onChange={(e) => setSettings({ ...settings, school_name: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Location</label>
              <input
                value={settings.school_location ?? ""}
                onChange={(e) => setSettings({ ...settings, school_location: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                H-Practice Track Capacity (Active Students at Once)
              </label>
              <input
                type="number"
                min={1}
                value={settings.h_practice_capacity ?? "1"}
                onChange={(e) => setSettings({ ...settings, h_practice_capacity: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Road-Practice Capacity (Per Time Slot)
              </label>
              <input
                type="number"
                min={1}
                value={settings.road_practice_capacity ?? "3"}
                onChange={(e) => setSettings({ ...settings, road_practice_capacity: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#102B50]/[0.06] pt-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#7C8CA3]">
            Public School Contact &amp; Guest Mode Policies
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Public Office Phone
              </label>
              <input
                type="tel"
                placeholder="Not configured"
                value={settings.school_phone ?? ""}
                onChange={(e) => setSettings({ ...settings, school_phone: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Public Office Email
              </label>
              <input
                type="email"
                placeholder="Not configured"
                value={settings.school_email ?? ""}
                onChange={(e) => setSettings({ ...settings, school_email: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Public Street Address
              </label>
              <input
                placeholder="Not configured"
                value={settings.school_address ?? ""}
                onChange={(e) => setSettings({ ...settings, school_address: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Operating Hours
              </label>
              <input
                placeholder="Not configured"
                value={settings.school_hours ?? ""}
                onChange={(e) => setSettings({ ...settings, school_hours: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                H-Practice Session Fee (INR)
              </label>
              <input
                type="number"
                min={100}
                max={50000}
                value={settings.h_practice_fee ?? "500"}
                onChange={(e) => setSettings({ ...settings, h_practice_fee: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Road-Practice Session Fee (INR)
              </label>
              <input
                type="number"
                min={100}
                max={50000}
                value={settings.road_practice_fee ?? "600"}
                onChange={(e) => setSettings({ ...settings, road_practice_fee: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Guest Unpaid Hold (Minutes)
              </label>
              <input
                type="number"
                min={15}
                max={1440}
                value={settings.guest_reservation_hold_minutes ?? "30"}
                onChange={(e) =>
                  setSettings({ ...settings, guest_reservation_hold_minutes: e.target.value })
                }
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-[#102B50]/[0.06] pt-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#7C8CA3]">
            Fees &amp; Voucher Configuration
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Default Registration Fee (INR)
              </label>
              <input
                type="number"
                min={0}
                value={settings.default_registration_fee ?? "12500"}
                onChange={(e) =>
                  setSettings({ ...settings, default_registration_fee: e.target.value })
                }
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Voucher Min Threshold (INR)
              </label>
              <input
                type="number"
                min={0}
                value={settings.voucher_min_threshold ?? "15000"}
                onChange={(e) =>
                  setSettings({ ...settings, voucher_min_threshold: e.target.value })
                }
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Voucher Discount Amount (INR)
              </label>
              <input
                type="number"
                min={0}
                value={settings.voucher_discount_amount ?? "1000"}
                onChange={(e) =>
                  setSettings({ ...settings, voucher_discount_amount: e.target.value })
                }
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 veena-btn-primary text-xs font-semibold disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
          {saved && <span className="text-xs font-semibold text-[#1E5BB8]">Settings saved.</span>}
          {saveError && <span className="text-xs font-semibold text-[#B83B37]">{saveError}</span>}
        </div>
      </form>

      {/* Pending Password Reset Requests */}
      {resetRequests.length > 0 && (
        <div className="veena-card p-6 space-y-3 border-amber-200/80">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#C48A20]" />
            <h2 className="text-base font-medium text-[#102B50]">
              Pending Password Reset Requests ({resetRequests.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {resetRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-[#F0F5FC]/85 border border-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#102B50]">
                    {req.user.fullName} ({req.user.role}) • Submitted ID: {req.submittedId}
                  </p>
                  <p className="text-[#4E607A]">
                    Phone verified: {req.phone} • Requested{" "}
                    {new Date(req.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => resetUserPassword(req.user)}
                    className="px-3 py-1.5 veena-btn-primary text-xs font-semibold"
                  >
                    Issue Temp Password
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissResetRequest(req.user.id)}
                    className="px-3 py-1.5 veena-btn-secondary text-xs font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* User & Admin Account Management */}
      <div className="veena-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1E5BB8]" />
            <h2 className="text-base font-medium text-[#102B50]">
              User &amp; Admin Account Management
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 veena-input text-xs font-semibold"
            >
              <option value="">All Roles</option>
              <option value="ADMIN">Admins</option>
              <option value="INSTRUCTOR">Instructors</option>
              <option value="STUDENT">Students</option>
            </select>
            <button
              type="button"
              onClick={() => setShowAddAdmin((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-primary text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Admin
            </button>
          </div>
        </div>

        {userActionError && (
          <div className="rounded-xl bg-red-50/90 border border-red-200 px-4 py-2.5 text-xs font-semibold text-[#B83B37]">
            {userActionError}
          </div>
        )}

        {issuedCreds && (
          <div className="rounded-2xl bg-[#E6F0FD]/80 border border-[#1E5BB8]/25 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-[#102B50]">{issuedCreds.label}</p>
              <button
                type="button"
                onClick={() => setIssuedCreds(null)}
                className="text-[#4E607A] underline"
              >
                Close
              </button>
            </div>
            <p className="text-[#102B50]">
              User ID: <span className="font-mono font-semibold">{issuedCreds.userCode}</span> •
              Email: <span className="font-semibold">{issuedCreds.email}</span> • Temporary
              Password:{" "}
              <span className="font-mono font-semibold text-[#1E5BB8]">
                {issuedCreds.temporaryPassword}
              </span>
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
              {copied ? "Copied!" : "Copy Credentials"}
            </button>
          </div>
        )}

        {showAddAdmin && (
          <form
            onSubmit={handleCreateAdmin}
            className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 space-y-3"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#102B50] flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-[#1E5BB8]" />
              New Office Administrator Account
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <input
                required
                placeholder="Full Name"
                value={adminForm.fullName}
                onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                className="px-3 py-2 veena-input"
              />
              <input
                required
                type="email"
                placeholder="Admin Email"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                className="px-3 py-2 veena-input"
              />
              <input
                required
                placeholder="Phone"
                value={adminForm.phone}
                onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
                className="px-3 py-2 veena-input"
              />
              <input
                placeholder="Admin ID (Optional)"
                value={adminForm.userCode}
                onChange={(e) =>
                  setAdminForm({ ...adminForm, userCode: e.target.value.toUpperCase() })
                }
                className="px-3 py-2 veena-input uppercase"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B50] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminForm.generateTempPassword}
                  onChange={(e) =>
                    setAdminForm({ ...adminForm, generateTempPassword: e.target.checked })
                  }
                  className="accent-[#1E5BB8]"
                />
                Generate secure temporary password
              </label>
              {!adminForm.generateTempPassword && (
                <input
                  type="text"
                  required
                  minLength={8}
                  placeholder="Temporary password"
                  value={adminForm.password}
                  onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  className="px-3 py-2 veena-input text-xs"
                />
              )}
              <button type="submit" className="px-4 py-2 veena-btn-primary text-xs font-semibold">
                Create Admin
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F0F5FC]/80 border-b border-[#102B50]/[0.06] text-[#4E607A]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Name</th>
                <th className="py-2.5 px-3 font-semibold">User ID</th>
                <th className="py-2.5 px-3 font-semibold">Role</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Last Sign In</th>
                <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#102B50]/[0.06]">
              {visibleUsers.map((u) => {
                const displayCode =
                  u.userCode ??
                  u.studentProfile?.studentCode ??
                  u.instructorProfile?.instructorCode ??
                  "—";
                return (
                  <tr key={u.id} className="hover:bg-white/50 transition">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#102B50]">{u.fullName}</p>
                      <p className="text-[11px] text-[#4E607A]">{u.email}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#102B50]">{displayCode}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#1E5BB8]">{u.role}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />
                        {u.studentProfile?.status && u.studentProfile.status !== "ACTIVE" && (
                          <StatusBadge status={u.studentProfile.status} />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#4E607A]">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never"}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => resetUserPassword(u)}
                        className="px-2.5 py-1 veena-btn-secondary text-[11px] font-semibold text-[#1E5BB8]"
                      >
                        Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserActive(u)}
                        className="px-2.5 py-1 veena-btn-secondary text-[11px] font-semibold"
                      >
                        {u.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Own Admin Password Update */}
      <ChangePasswordCard />

      {health?.integrations && (
        <div className="veena-card p-6 space-y-3">
          <h2 className="text-base font-medium text-[#102B50]">Modular Integration Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 space-y-1">
              <p className="font-semibold text-[#102B50]">GPS/SOS Tracker Layer</p>
              <p className="text-[#4E607A]">Mode: {health.integrations.gpsTracker.mode}</p>
              {health.integrations.gpsTracker.missingConfig.length > 0 && (
                <p className="text-[11px] text-[#9B6B16]">
                  Missing env: {health.integrations.gpsTracker.missingConfig.join(", ")}
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 space-y-1">
              <p className="font-semibold text-[#102B50]">Online Payment Gateway</p>
              <p className="text-[#4E607A]">
                {health.integrations.payments.onlineGatewayConfigured
                  ? "Configured"
                  : "Office Manual Payments Active"}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F0F5FC]/85 border border-white/80 p-4 space-y-1">
              <p className="font-semibold text-[#102B50]">External Notifications</p>
              <p className="text-[#4E607A]">
                In-App: Active • Email:{" "}
                {health.integrations.notifications.emailConfigured ? "Configured" : "Not configured"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
