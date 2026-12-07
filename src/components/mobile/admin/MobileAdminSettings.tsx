"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Save, Shield, Users } from "lucide-react";
import { ChangePasswordCard } from "@/components/ui/ChangePasswordCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import {
  MobileBottomSheet,
  MobilePageHeader,
  MobilePillTabs,
} from "@/components/mobile/MobilePrimitives";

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

type SettingsTab = "policies" | "accounts" | "security";

export function MobileAdminSettings() {
  const [tab, setTab] = useState<SettingsTab>("policies");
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

  const [addAdminOpen, setAddAdminOpen] = useState(false);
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
    if (!sRes.ok) throw new Error("Failed to load school settings.");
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
        if (!active) return;
        setSettings(res.map);
        setHealth(res.healthJson);
        setUsers(res.users);
        setResetRequests(res.resetRequests);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading settings");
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
    setAddAdminOpen(false);
    setAdminForm({
      fullName: "",
      email: "",
      phone: "",
      userCode: "",
      password: "",
      generateTempPassword: true,
    });
    await load();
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
    await load();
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
    await load();
  }

  async function dismissResetRequest(userId: string) {
    setUserActionError(null);
    await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dismissResetRequests: true }),
    });
    await load();
  }

  if (loading) return <LoadingState label="Loading School Settings..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const visibleUsers = roleFilter ? users.filter((u) => u.role === roleFilter) : users;

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="System Settings"
        subtitle="School capacities, user accounts, password resets, and health."
      />

      <MobilePillTabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "policies", label: "Policies" },
          { key: "accounts", label: "Accounts", count: users.length + resetRequests.length },
          { key: "security", label: "Security & Health" },
        ]}
      />

      {issuedCreds && (
        <div className="rounded-2xl border border-[#1E5BB8]/25 bg-[#E6F0FD]/80 p-4 space-y-2 text-xs text-[#102B50]">
          <p className="font-semibold">{issuedCreds.label}</p>
          <p>
            ID: <span className="font-mono font-semibold">{issuedCreds.userCode}</span> • Email:{" "}
            {issuedCreds.email}
          </p>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/90 px-3 py-2">
            <span className="font-mono font-bold text-[#1E5BB8]">
              {issuedCreds.temporaryPassword}
            </span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(issuedCreds.temporaryPassword);
                setCopied(true);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5BB8]"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {tab === "policies" ? (
        <form onSubmit={handleSave} className="veena-card p-4 space-y-3">
          {saveError && (
            <p className="rounded-xl bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#991B1B]">
              {saveError}
            </p>
          )}
          {saved && (
            <p className="rounded-xl bg-[#16A34A]/10 px-3 py-2 text-xs font-medium text-[#166534]">
              Settings updated.
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">School Name</label>
            <input
              value={settings.school_name ?? ""}
              onChange={(e) => setSettings({ ...settings, school_name: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Location</label>
            <input
              value={settings.school_location ?? ""}
              onChange={(e) => setSettings({ ...settings, school_location: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Office Phone</label>
              <input
                type="tel"
                placeholder="Not configured"
                value={settings.school_phone ?? ""}
                onChange={(e) => setSettings({ ...settings, school_phone: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Office Email</label>
              <input
                type="email"
                placeholder="Not configured"
                value={settings.school_email ?? ""}
                onChange={(e) => setSettings({ ...settings, school_email: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Office Address</label>
            <input
              placeholder="Not configured"
              value={settings.school_address ?? ""}
              onChange={(e) => setSettings({ ...settings, school_address: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Operating Hours</label>
            <input
              placeholder="Not configured"
              value={settings.school_hours ?? ""}
              onChange={(e) => setSettings({ ...settings, school_hours: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">H Fee (₹)</label>
              <input
                type="number"
                min={100}
                max={50000}
                value={settings.h_practice_fee ?? "500"}
                onChange={(e) => setSettings({ ...settings, h_practice_fee: e.target.value })}
                className="veena-input w-full px-2.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Road Fee (₹)</label>
              <input
                type="number"
                min={100}
                max={50000}
                value={settings.road_practice_fee ?? "600"}
                onChange={(e) => setSettings({ ...settings, road_practice_fee: e.target.value })}
                className="veena-input w-full px-2.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Hold (min)</label>
              <input
                type="number"
                min={15}
                max={1440}
                value={settings.guest_reservation_hold_minutes ?? "30"}
                onChange={(e) =>
                  setSettings({ ...settings, guest_reservation_hold_minutes: e.target.value })
                }
                className="veena-input w-full px-2.5 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">H-Track Cap</label>
              <input
                type="number"
                value={settings.h_practice_capacity ?? "1"}
                onChange={(e) => setSettings({ ...settings, h_practice_capacity: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Road Cap</label>
              <input
                type="number"
                value={settings.road_practice_capacity ?? "3"}
                onChange={(e) => setSettings({ ...settings, road_practice_capacity: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">
              Default Registration Fee (₹)
            </label>
            <input
              type="number"
              value={settings.default_registration_fee ?? "12500"}
              onChange={(e) => setSettings({ ...settings, default_registration_fee: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Voucher Min Fee (₹)
              </label>
              <input
                type="number"
                value={settings.voucher_min_threshold ?? "15000"}
                onChange={(e) => setSettings({ ...settings, voucher_min_threshold: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Default Discount (₹)
              </label>
              <input
                type="number"
                value={settings.voucher_discount_amount ?? "1000"}
                onChange={(e) => setSettings({ ...settings, voucher_discount_amount: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save School Policies"}
          </button>
        </form>
      ) : tab === "accounts" ? (
        <div className="space-y-4">
          {userActionError && (
            <div className="rounded-2xl border border-[#EF4444]/25 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
              {userActionError}
            </div>
          )}

          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="veena-input flex-1 px-3 py-2 text-xs min-h-[40px]"
            >
              <option value="">All Roles</option>
              <option value="ADMIN">Admins</option>
              <option value="INSTRUCTOR">Instructors</option>
              <option value="STUDENT">Students</option>
            </select>
            <button
              type="button"
              onClick={() => setAddAdminOpen(true)}
              className="min-h-[40px] px-3.5 veena-btn-primary text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Admin
            </button>
          </div>

          {resetRequests.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#B45309]">
                Password Reset Requests ({resetRequests.length})
              </h3>
              {resetRequests.map((req) => (
                <div key={req.id} className="veena-card p-3.5 space-y-2">
                  <div>
                    <p className="text-sm font-semibold text-[#102B50]">{req.user.fullName}</p>
                    <p className="text-xs text-[#4E607A]">
                      {req.user.role} • {req.submittedId} • {req.phone}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => resetUserPassword(req.user)}
                      className="flex-1 min-h-[36px] veena-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Issue Temp Password
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissResetRequest(req.user.id)}
                      className="min-h-[36px] px-3 veena-btn-secondary text-xs font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Portal Users ({visibleUsers.length})
            </h3>
            {visibleUsers.map((u) => (
              <div key={u.id} className="veena-card p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#102B50] truncate">{u.fullName}</p>
                    <p className="text-xs text-[#4E607A] truncate">
                      {u.role} •{" "}
                      {u.userCode ??
                        u.studentProfile?.studentCode ??
                        u.instructorProfile?.instructorCode ??
                        u.email}
                    </p>
                    <p className="text-[11px] text-[#7C8CA3]">{u.phone}</p>
                  </div>
                  <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => resetUserPassword(u)}
                    className="flex-1 min-h-[36px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#1E5BB8]" />
                    Reset Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleUserActive(u)}
                    className="min-h-[36px] px-3 veena-btn-secondary text-xs font-semibold"
                  >
                    {u.isActive ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <ChangePasswordCard />
          {health && (
            <div className="veena-card p-4 space-y-2 text-xs">
              <h3 className="font-semibold text-[#102B50] flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-[#1E5BB8]" />
                Integration &amp; System Health
              </h3>
              <p className="text-[#4E607A]">
                Database: <strong className="text-[#16A34A]">{health.database}</strong>
              </p>
              {health.integrations && (
                <>
                  <p className="text-[#4E607A]">
                    GPS Tracker: {health.integrations.gpsTracker.providerName} (
                    {health.integrations.gpsTracker.mode})
                  </p>
                  <p className="text-[#4E607A]">
                    Email Alerts:{" "}
                    {health.integrations.notifications.emailConfigured ? "Configured" : "Not configured"}
                  </p>
                  <p className="text-[#4E607A]">
                    WhatsApp:{" "}
                    {health.integrations.notifications.whatsappConfigured
                      ? "Configured"
                      : "Not configured"}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <MobileBottomSheet
        open={addAdminOpen}
        onClose={() => setAddAdminOpen(false)}
        title="Create Admin Account"
      >
        <form onSubmit={handleCreateAdmin} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Full Name</label>
            <input
              required
              value={adminForm.fullName}
              onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#102B50] mb-1">Email</label>
            <input
              type="email"
              required
              value={adminForm.email}
              onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
              className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone</label>
              <input
                required
                value={adminForm.phone}
                onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                User Code (optional)
              </label>
              <input
                value={adminForm.userCode}
                onChange={(e) => setAdminForm({ ...adminForm, userCode: e.target.value })}
                placeholder="ADM-002"
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#102B50]">
            <input
              type="checkbox"
              checked={adminForm.generateTempPassword}
              onChange={(e) =>
                setAdminForm({ ...adminForm, generateTempPassword: e.target.checked })
              }
            />
            Generate temporary password automatically
          </label>
          {!adminForm.generateTempPassword && (
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">
                Initial Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={adminForm.password}
                onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                className="veena-input w-full px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>
          )}
          <button
            type="submit"
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            Create Admin Account
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
