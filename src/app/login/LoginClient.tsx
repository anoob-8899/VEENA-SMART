"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Lock, Phone, User } from "lucide-react";

interface LoginClientProps {
  sessionExpired?: boolean;
}

export function LoginClient({ sessionExpired = false }: LoginClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");

  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    sessionExpired ? "Your session expired or was signed out. Please sign in again." : null
  );
  const [loading, setLoading] = useState(false);

  const [recoveryUserId, setRecoveryUserId] = useState("");
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [recoveryStatus, setRecoveryStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: userId.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        redirectTo?: string;
        user?: { role: "ADMIN" | "INSTRUCTOR" | "STUDENT" };
      };
      if (!res.ok || !data.user) {
        setError(data.error || "Sign in failed.");
        setLoading(false);
        return;
      }

      const roleTarget =
        data.user.role === "ADMIN"
          ? "/admin"
          : data.user.role === "INSTRUCTOR"
            ? "/instructor"
            : "/student";
      router.replace(roleTarget);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRecoveryStatus(null);
    setRecoveryLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: recoveryUserId.trim(),
          phone: recoveryPhone.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setRecoveryStatus({
          type: "err",
          text: data.error || "Unable to submit password recovery request.",
        });
      } else {
        setRecoveryStatus({
          type: "ok",
          text:
            data.message ||
            "Your recovery request has been logged for the Veena Driving School office.",
        });
        setRecoveryPhone("");
      }
    } catch {
      setRecoveryStatus({
        type: "err",
        text: "Network error while submitting recovery request.",
      });
    } finally {
      setRecoveryLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="veena-panel p-6 sm:p-8 space-y-6">
          {/* Veena Branding & Existing Logo */}
          <div className="flex flex-col items-center text-center space-y-3">
            <Link
              href="/"
              className="inline-flex flex-col items-center gap-2.5 group no-underline"
              aria-label="Veena Driving School Home"
            >
              <div className="relative h-14 w-14 rounded-2xl bg-white border border-[#102B50]/10 p-1.5 flex items-center justify-center overflow-hidden shadow-[0_6px_18px_-4px_rgba(16,43,80,0.12)] transition-transform duration-200 group-hover:scale-[1.03]">
                <Image
                  src="/images/veena-logo.png"
                  alt="Veena Driving School Logo"
                  width={48}
                  height={48}
                  className="object-contain h-full w-full"
                  priority
                />
              </div>
              <div className="leading-tight">
                <span className="block text-base font-bold tracking-tight text-[#102B50]">
                  Veena Driving School
                </span>
                <span className="block text-[11px] font-medium text-[#4E607A]">
                  Changanassery, Kerala
                </span>
              </div>
            </Link>

            {mode === "signin" ? (
              <div className="pt-1">
                <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#102B50]">
                  Welcome Back
                </h1>
                <p className="text-xs sm:text-sm text-[#4E607A] mt-1">
                  Sign in with your assigned User ID and password.
                </p>
              </div>
            ) : (
              <div className="pt-1">
                <h1 className="text-2xl font-semibold tracking-tight text-[#102B50]">
                  Reset Password Request
                </h1>
                <p className="text-xs sm:text-sm text-[#4E607A] mt-1">
                  Verify your User ID and phone number to notify the school office.
                </p>
              </div>
            )}
          </div>

          {mode === "signin" ? (
            <>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200/80 bg-red-50/90 px-4 py-3 text-xs font-medium text-[#C84B47]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label
                    htmlFor="userId"
                    className="block text-xs font-semibold text-[#102B50] mb-1.5"
                  >
                    User ID
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="userId"
                      name="userId"
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      placeholder="Enter your User ID or email"
                      className="w-full pl-10 pr-3.5 py-2.5 veena-input text-sm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password"
                      className="block text-xs font-semibold text-[#102B50]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryUserId(userId);
                        setRecoveryStatus(null);
                        setMode("forgot");
                      }}
                      className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 veena-input text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C8CA3] hover:text-[#102B50] transition p-0.5"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 veena-btn-primary text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              {recoveryStatus && (
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                    recoveryStatus.type === "ok"
                      ? "border-[#1E5BB8]/25 bg-[#E6F0FD]/80 text-[#102B50]"
                      : "border-red-200/80 bg-red-50/90 text-[#C84B47]"
                  }`}
                >
                  {recoveryStatus.text}
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="recoveryUserId"
                    className="block text-xs font-semibold text-[#102B50] mb-1.5"
                  >
                    User ID
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="recoveryUserId"
                      name="recoveryUserId"
                      type="text"
                      required
                      value={recoveryUserId}
                      onChange={(e) => setRecoveryUserId(e.target.value)}
                      placeholder="Enter your User ID or email"
                      className="w-full pl-10 pr-3.5 py-2.5 veena-input text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="recoveryPhone"
                    className="block text-xs font-semibold text-[#102B50] mb-1.5"
                  >
                    Registered Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="recoveryPhone"
                      name="recoveryPhone"
                      type="tel"
                      required
                      value={recoveryPhone}
                      onChange={(e) => setRecoveryPhone(e.target.value)}
                      placeholder="Enter registered phone number"
                      className="w-full pl-10 pr-3.5 py-2.5 veena-input text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={recoveryLoading}
                  className="w-full py-3 veena-btn-primary text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {recoveryLoading ? "Submitting request..." : "Request Password Reset"}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setRecoveryStatus(null);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
