"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";

interface CourseOption {
  id: string;
  name: string;
  feeAmount: number;
}

export default function RegisterPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
    emergencyContact: "",
    courseId: "",
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/public/data")
      .then((r) => r.json())
      .then((d: { courses?: CourseOption[] }) => {
        if (d.courses) setCourses(d.courses);
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }
      router.push("/student");
      router.refresh();
    } catch {
      setError("Network error during registration.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="veena-panel max-w-lg w-full p-8 space-y-6">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
              Student Enrollment
            </span>
            <h1 className="text-2xl font-light text-[#102B50] mt-3">Student Registration</h1>
            <p className="text-sm text-[#4E607A] mt-1">
              New accounts start as Pending and are activated after office verification by Veena Driving School.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200/80 bg-red-50/85 px-4 py-3 text-xs font-medium text-[#C84B47]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#102B50] mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Changanassery, Kerala"
                className="w-full px-3.5 py-2.5 veena-input text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">Preferred Course</label>
                <select
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                >
                  <option value="">Select at office</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (INR {c.feeAmount})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1">
                  Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 veena-input text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 veena-btn-primary text-sm font-semibold disabled:opacity-60"
            >
              {loading ? "Submitting registration..." : "Register Account"}
            </button>
          </form>

          <p className="text-xs text-center text-[#4E607A]">
            Already registered?{" "}
            <Link href="/login" className="font-semibold text-[#1E5BB8] hover:text-[#102B50]">
              Sign in here
            </Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
