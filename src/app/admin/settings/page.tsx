"use client";

import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface IntegrationHealth {
  database: string;
  integrations: {
    gpsTracker: { mode: string; providerName: string; missingConfig: string[] };
    notifications: { emailConfigured: boolean; whatsappConfigured: boolean };
    payments: { onlineGatewayConfigured: boolean; missingConfig: string[] };
  };
}

const DEFAULT_SETTINGS: Record<string, string> = {
  school_name: "Veena Driving School",
  school_location: "Changanassery, Kerala, India",
  h_practice_capacity: "1",
  road_practice_capacity: "3",
  default_registration_fee: "12500",
  voucher_min_threshold: "15000",
  voucher_discount_amount: "1000",
};

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<IntegrationHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchSettingsData = useCallback(async () => {
    const [sRes, hRes] = await Promise.all([fetch("/api/admin/settings"), fetch("/api/health")]);
    if (!sRes.ok) {
      throw new Error("Failed to load school settings.");
    }
    const sJson = (await sRes.json()) as { settings: Array<{ key: string; value: string }> };
    const map: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const item of sJson.settings) {
      map[item.key] = item.value;
    }
    const healthJson = hRes.ok ? ((await hRes.json()) as IntegrationHealth) : null;
    return { map, healthJson };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { map, healthJson } = await fetchSettingsData();
      setSettings(map);
      setHealth(healthJson);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading settings");
    } finally {
      setLoading(false);
    }
  }, [fetchSettingsData]);

  useEffect(() => {
    let active = true;
    fetchSettingsData()
      .then(({ map, healthJson }) => {
        if (active) {
          setSettings(map);
          setHealth(healthJson);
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

  if (loading) return <LoadingState label="Loading School Settings..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">School & Session Settings</h1>
        <p className="text-sm text-[#4E607A]">
          Configure school identity, practice capacities, registration fees, and voucher thresholds.
        </p>
      </div>

      <form onSubmit={handleSave} className="veena-card p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#7C8CA3]">
            School & Practice Capacity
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
            Fees & Voucher Configuration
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

      {health && (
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
