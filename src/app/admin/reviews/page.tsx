"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface ReviewRow {
  id: string;
  rating: number;
  comment: string;
  isModerated: boolean;
  adminResponse?: string | null;
  createdAt: string;
  student: { user: { fullName: string } };
  instructor: { id: string; user: { fullName: string } };
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, string>>({});

  async function fetchReviews() {
    const res = await fetch("/api/reviews");
    if (!res.ok) throw new Error("Failed to fetch reviews.");
    return ((await res.json()) as { reviews: ReviewRow[] }).reviews;
  }

  async function load() {
    setLoading(true);
    try {
      setReviews(await fetchReviews());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchReviews()
      .then((data) => {
        if (active) setReviews(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function moderate(id: string, isModerated: boolean) {
    await fetch(`/api/reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isModerated }),
    });
    load();
  }

  async function saveResponse(id: string) {
    await fetch(`/api/reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminResponse: responses[id] ?? "" }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">Reviews & Feedback Moderation</h1>
        <p className="text-sm text-[#4E607A]">
          Monitor instructor ratings, moderate inappropriate feedback, and respond to student comments.
        </p>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : reviews.length === 0 ? (
        <EmptyState title="No Reviews" description="Student reviews will appear here once submitted." />
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div key={rev.id} className="veena-card p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#102B50]">
                    {rev.student.user.fullName}{" "}
                    <span className="font-normal text-[#4E607A]">reviewed</span>{" "}
                    {rev.instructor.user.fullName}
                  </p>
                  <p className="text-xs text-[#4E607A]">{new Date(rev.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 text-[#C48A20]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => moderate(rev.id, !rev.isModerated)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold transition ${
                      rev.isModerated
                        ? "bg-amber-50 text-[#9B6B16] border border-amber-200/70"
                        : "bg-[#F0F5FC] text-[#4E607A] hover:bg-red-50 hover:text-[#C84B47]"
                    }`}
                  >
                    {rev.isModerated ? "Hidden (Restore)" : "Hide Review"}
                  </button>
                </div>
              </div>

              <p className="text-sm text-[#102B50]">{rev.comment}</p>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={rev.adminResponse || "Write an official school response..."}
                  value={responses[rev.id] ?? rev.adminResponse ?? ""}
                  onChange={(e) => setResponses({ ...responses, [rev.id]: e.target.value })}
                  className="flex-1 px-3 py-2 veena-input text-xs"
                />
                <button
                  type="button"
                  onClick={() => saveResponse(rev.id)}
                  className="px-4 py-2 veena-btn-primary text-xs font-semibold"
                >
                  Save Reply
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
