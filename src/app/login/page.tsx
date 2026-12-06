"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { role: "ADMIN" | "INSTRUCTOR" | "STUDENT" };
      };
      if (!res.ok || !data.user) {
        setError(data.error || "Sign in failed.");
        setLoading(false);
        return;
      }

      if (data.user.role === "ADMIN") router.push("/admin");
      else if (data.user.role === "INSTRUCTOR") router.push("/instructor");
      else router.push("/student");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="veena-panel max-w-md w-full p-8 space-y-6">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
              Veena Portal Access
            </span>
            <h1 className="text-2xl font-light text-[#102B50] mt-3">Sign In</h1>
            <p className="text-sm text-[#4E607A] mt-1">
              Access your assigned student, instructor, or administrator dashboard.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200/80 bg-red-50/85 px-4 py-3 text-xs font-medium text-[#C84B47]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#7C8CA3] absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 veena-btn-primary text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-xs text-center text-[#4E607A]">
            New student at Veena Driving School?{" "}
            <Link href="/register" className="font-semibold text-[#1E5BB8] hover:text-[#102B50]">
              Create student account
            </Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
