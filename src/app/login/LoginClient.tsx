"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Compass, Eye, EyeOff, Lock, Phone, User } from "lucide-react";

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
    if (loading) return;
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
    if (recoveryLoading) return;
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
    <div className="min-h-[100dvh] bg-[var(--veena-bg)] text-[var(--veena-text)] flex flex-col md:items-center md:justify-center md:px-6 md:py-10">
      <div className="w-full flex-1 md:flex-initial md:max-w-5xl md:bg-[var(--veena-white)] md:rounded-[32px] md:border md:border-[var(--veena-border-subtle)] md:shadow-[0_16px_40px_-10px_rgba(16,43,80,0.10)] md:overflow-hidden flex flex-col md:grid md:grid-cols-12">
        {/* Upper Header Section (Mobile: ~36dvh navy header with 28px rounded bottom; Desktop: left branded column) */}
        <header className="relative w-full min-h-[33dvh] sm:min-h-[35dvh] md:min-h-[580px] md:col-span-5 rounded-b-[28px] md:rounded-none bg-gradient-to-br from-[#102B50] via-[#143566] to-[#1E5BB8] text-white px-6 pt-5 pb-6 md:p-8 flex flex-col justify-between overflow-hidden">
          {/* Subtle Driving-Inspired Geometric Pattern (Steering Wheel & Road Markings) */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]"
            viewBox="0 0 400 400"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            {/* Outer steering wheel rings */}
            <circle cx="320" cy="70" r="110" stroke="white" strokeWidth="14" />
            <circle cx="320" cy="70" r="32" stroke="white" strokeWidth="10" />
            <path d="M215 70H288M352 70H425M320 102V178" stroke="white" strokeWidth="12" strokeLinecap="round" />
            {/* Curved road lane arcs */}
            <path d="M-30 330C90 250 210 250 360 360" stroke="white" strokeWidth="3" strokeDasharray="16 14" />
            <path d="M-30 365C95 285 215 285 365 395" stroke="white" strokeWidth="2" />
          </svg>

          <div className="relative z-10 flex items-center justify-between">
            <Link
              href="/"
              aria-label="Back to welcome screen"
              className="h-11 w-11 rounded-[12px] bg-white/12 hover:bg-white/20 border border-white/20 flex items-center justify-center text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white no-underline"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <div className="flex items-center gap-2.5 bg-white/95 text-[#102B50] px-2.5 py-1.5 rounded-[12px] shadow-xs">
              <Image
                src="/images/veena-logo.png"
                alt="Veena Driving School Logo"
                width={26}
                height={26}
                className="object-contain h-6 w-6"
                priority
              />
              <span className="text-xs font-bold tracking-tight pr-0.5">Veena Smart</span>
            </div>
          </div>

          <div className="relative z-10 space-y-2 pt-6 md:pt-0">
            <h1 className="text-[32px] sm:text-[36px] font-bold tracking-tight leading-[1.15] text-white">
              {mode === "signin" ? (
                <>
                  <span className="block font-medium text-white/90">Sign in to</span>
                  <span className="block">Continue</span>
                </>
              ) : (
                <>
                  <span className="block font-medium text-white/90">Password</span>
                  <span className="block">Recovery</span>
                </>
              )}
            </h1>
            <p className="text-sm text-white/80 max-w-xs leading-relaxed">
              {mode === "signin"
                ? "Access your Student, Instructor, or Administrator portal with your office-issued credentials."
                : "Submit your User ID and registered phone number to notify the school office."}
            </p>
          </div>
        </header>

        {/* Lower Login Form */}
        <main className="flex-1 md:col-span-7 flex flex-col justify-center px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-10 md:py-10">
          <div className="w-full max-w-[420px] mx-auto space-y-4 sm:space-y-5">
            {mode === "signin" ? (
              <>
                <div className="space-y-1">
                  <h2 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[var(--veena-text)]">
                    Sign in
                  </h2>
                  <p className="text-[13px] text-[var(--veena-text-secondary)]">
                    Use your Student, Instructor, or Admin ID.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-[12px] bg-[#C84B47]/10 border border-[#C84B47]/25 px-4 py-3 text-[13px] text-[#9E2E2B] font-medium"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label
                      htmlFor="userId"
                      className="block text-[13px] font-semibold text-[var(--veena-text)] mb-1.5"
                    >
                      User ID
                    </label>
                    <div className="relative">
                      <User className="h-4 w-4 text-[var(--veena-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="userId"
                        name="userId"
                        type="text"
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        value={userId}
                        onChange={(e) => setUserId(e.target.value)}
                        placeholder="Enter your ID"
                        className="w-full h-[52px] rounded-[12px] bg-[var(--veena-surface)] border border-[var(--veena-border-subtle)] pl-11 pr-4 text-[15px] text-[var(--veena-text)] placeholder:text-[var(--veena-muted)] transition focus:outline-none focus:bg-[var(--veena-white)] focus:border-[var(--veena-accent)] focus:ring-3 focus:ring-[var(--veena-accent)]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="password"
                        className="block text-[13px] font-semibold text-[var(--veena-text)]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("forgot");
                          setError(null);
                          setRecoveryStatus(null);
                          setRecoveryUserId(userId);
                        }}
                        className="text-[12px] font-semibold text-[var(--veena-accent)] hover:text-[var(--veena-accent-hover)] transition cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-[var(--veena-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-[52px] rounded-[12px] bg-[var(--veena-surface)] border border-[var(--veena-border-subtle)] pl-11 pr-12 text-[15px] text-[var(--veena-text)] placeholder:text-[var(--veena-muted)] transition focus:outline-none focus:bg-[var(--veena-white)] focus:border-[var(--veena-accent)] focus:ring-3 focus:ring-[var(--veena-accent)]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[var(--veena-text-secondary)] hover:text-[var(--veena-text)] hover:bg-white/70 transition cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-[54px] rounded-[14px] bg-[var(--veena-accent)] hover:bg-[var(--veena-accent-hover)] active:scale-[0.99] text-white text-[16px] font-semibold transition-all duration-150 shadow-[0_6px_18px_-4px_rgba(30,91,184,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--veena-accent)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? "Signing in..." : "Sign In"}
                  </button>
                </form>

                {/* Subtle divider + Guest Mode CTA */}
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[var(--veena-border-subtle)]" />
                    <span className="text-[12px] font-medium uppercase tracking-wider text-[var(--veena-muted)]">
                      or
                    </span>
                    <div className="h-px flex-1 bg-[var(--veena-border-subtle)]" />
                  </div>

                  <Link
                    href="/guest"
                    className="w-full h-[52px] rounded-[14px] border border-[var(--veena-text)]/15 bg-[var(--veena-white)] hover:bg-[var(--veena-accent-soft)] text-[var(--veena-text)] text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--veena-accent)] no-underline"
                  >
                    <Compass className="h-4 w-4 text-[var(--veena-accent)]" />
                    Continue as Guest
                  </Link>
                </div>

                <p className="text-[12px] text-center text-[var(--veena-muted)] pt-1">
                  All accounts are created and managed by the Veena Driving School office.
                </p>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <h2 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[var(--veena-text)]">
                    Request Password Reset
                  </h2>
                  <p className="text-[13px] text-[var(--veena-text-secondary)]">
                    An office administrator will verify your identity and issue a temporary password.
                  </p>
                </div>

                {recoveryStatus && (
                  <div
                    role="status"
                    className={`rounded-[12px] px-4 py-3 text-[13px] font-medium border ${
                      recoveryStatus.type === "ok"
                        ? "bg-[var(--veena-accent-soft)] border-[var(--veena-accent)]/25 text-[var(--veena-text)]"
                        : "bg-[#C84B47]/10 border-[#C84B47]/25 text-[#9E2E2B]"
                    }`}
                  >
                    {recoveryStatus.text}
                  </div>
                )}

                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="recoveryUserId"
                      className="block text-[13px] font-semibold text-[var(--veena-text)] mb-1.5"
                    >
                      User ID
                    </label>
                    <div className="relative">
                      <User className="h-4 w-4 text-[var(--veena-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recoveryUserId"
                        type="text"
                        required
                        autoComplete="username"
                        value={recoveryUserId}
                        onChange={(e) => setRecoveryUserId(e.target.value)}
                        placeholder="Enter your ID"
                        className="w-full h-[52px] rounded-[12px] bg-[var(--veena-surface)] border border-[var(--veena-border-subtle)] pl-11 pr-4 text-[15px] text-[var(--veena-text)] placeholder:text-[var(--veena-muted)] transition focus:outline-none focus:bg-[var(--veena-white)] focus:border-[var(--veena-accent)] focus:ring-3 focus:ring-[var(--veena-accent)]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="recoveryPhone"
                      className="block text-[13px] font-semibold text-[var(--veena-text)] mb-1.5"
                    >
                      Registered Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="h-4 w-4 text-[var(--veena-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recoveryPhone"
                        type="tel"
                        required
                        autoComplete="tel"
                        value={recoveryPhone}
                        onChange={(e) => setRecoveryPhone(e.target.value)}
                        placeholder="Enter registered phone number"
                        className="w-full h-[52px] rounded-[12px] bg-[var(--veena-surface)] border border-[var(--veena-border-subtle)] pl-11 pr-4 text-[15px] text-[var(--veena-text)] placeholder:text-[var(--veena-muted)] transition focus:outline-none focus:bg-[var(--veena-white)] focus:border-[var(--veena-accent)] focus:ring-3 focus:ring-[var(--veena-accent)]/15"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="w-full h-[54px] rounded-[14px] bg-[var(--veena-accent)] hover:bg-[var(--veena-accent-hover)] text-white text-[16px] font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    {recoveryLoading ? "Submitting Request..." : "Request Password Reset"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setRecoveryStatus(null);
                    }}
                    className="w-full h-[48px] rounded-[12px] border border-[var(--veena-border-subtle)] bg-[var(--veena-white)] hover:bg-[var(--veena-surface)] text-[var(--veena-text)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Sign In
                  </button>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
