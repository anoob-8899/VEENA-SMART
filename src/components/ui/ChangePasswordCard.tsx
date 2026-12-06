"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";

export function ChangePasswordCard({
  mustChangePassword = false,
}: {
  mustChangePassword?: boolean;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    if (newPassword !== confirmPassword) {
      setMessage({ type: "err", text: "New passwords do not match." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setMessage({ type: "err", text: json.error ?? "Unable to update password." });
      } else {
        setMessage({
          type: "ok",
          text: json.message ?? "Password updated successfully.",
        });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch {
      setMessage({ type: "err", text: "Network error while updating password." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form id="security" onSubmit={handleSubmit} className="veena-card p-6 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#1E5BB8]" />
          <h2 className="text-base font-medium text-[#102B50]">Account Security &amp; Password</h2>
        </div>
        {mustChangePassword && (
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-[#9B6B16]">
            Temporary Password Active
          </span>
        )}
      </div>

      <p className="text-xs text-[#4E607A]">
        Use at least 8 characters including both letters and numbers. Updating your password signs
        out older sessions automatically.
      </p>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            message.type === "ok"
              ? "border-[#1E5BB8]/25 bg-[#E6F0FD]/80 text-[#102B50]"
              : "border-red-200/80 bg-red-50/90 text-[#B83B37]"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Current Password
          </label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 veena-input"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            New Password
          </label>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 veena-input"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#102B50] mb-1">
            Confirm New Password
          </label>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 veena-input"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 veena-btn-primary text-xs font-semibold disabled:opacity-60"
      >
        {saving ? "Updating..." : "Update Password"}
      </button>
    </form>
  );
}
