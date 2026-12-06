"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquareReply, ShieldAlert, ShieldCheck, Star } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobileBottomSheet, MobilePageHeader } from "@/components/mobile/MobilePrimitives";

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

export function MobileAdminReviews() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<ReviewRow | null>(null);
  const [replyText, setReplyText] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchReviews = useCallback(async () => {
    const res = await fetch("/api/reviews");
    if (!res.ok) throw new Error("Failed to fetch reviews.");
    return ((await res.json()) as { reviews: ReviewRow[] }).reviews;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReviews(await fetchReviews());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading reviews");
    } finally {
      setLoading(false);
    }
  }, [fetchReviews]);

  useEffect(() => {
    let active = true;
    fetchReviews()
      .then((data) => {
        if (active) setReviews(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading reviews");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchReviews]);

  async function moderate(id: string, isModerated: boolean) {
    setFeedback(null);
    const res = await fetch(`/api/reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isModerated }),
    });
    if (res.ok) {
      setFeedback(isModerated ? "Review hidden from public list." : "Review restored.");
      await load();
    }
  }

  async function submitReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/reviews/${replyTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminResponse: replyText }),
      });
      if (res.ok) {
        setReplyTarget(null);
        setFeedback("Admin response saved.");
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="Reviews Moderation"
        subtitle="Inspect ratings, hide inappropriate feedback, and respond."
      />

      {feedback && (
        <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-medium text-[#166534]">
          {feedback}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading reviews..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : reviews.length === 0 ? (
        <EmptyState title="No Reviews" description="Student reviews appear here once submitted." />
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className={`veena-card p-4 space-y-2.5 ${rev.isModerated ? "opacity-75" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#102B50] truncate">
                    {rev.student.user.fullName}
                  </p>
                  <p className="text-xs text-[#4E607A]">
                    for {rev.instructor.user.fullName} •{" "}
                    {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/15 text-[#B45309] text-xs font-bold shrink-0">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {rev.rating}/5
                </span>
              </div>

              <p className="text-xs text-[#102B50] leading-relaxed">{rev.comment}</p>

              {rev.adminResponse && (
                <div className="rounded-xl bg-[#E6F0FD]/75 px-3 py-2 text-xs text-[#102B50]">
                  <span className="font-semibold text-[#1E5BB8]">School Reply: </span>
                  {rev.adminResponse}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#102B50]/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setReplyTarget(rev);
                    setReplyText(rev.adminResponse ?? "");
                  }}
                  className="min-h-[38px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageSquareReply className="h-3.5 w-3.5 text-[#1E5BB8]" />
                  {rev.adminResponse ? "Edit Reply" : "Reply"}
                </button>
                <button
                  type="button"
                  onClick={() => moderate(rev.id, !rev.isModerated)}
                  className={`min-h-[38px] rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    rev.isModerated
                      ? "bg-[#16A34A]/10 text-[#15803D] border border-[#16A34A]/25"
                      : "bg-[#EF4444]/10 text-[#B91C1C] border border-[#EF4444]/25"
                  }`}
                >
                  {rev.isModerated ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Restore
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Hide Review
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <MobileBottomSheet
        open={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title="Reply to Review"
        subtitle={replyTarget ? `${replyTarget.student.user.fullName} (${replyTarget.rating}/5)` : undefined}
      >
        <form onSubmit={submitReply} className="space-y-3">
          <textarea
            rows={4}
            required
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write the official school response..."
            className="veena-input w-full px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            {saving ? "Saving..." : "Save Response"}
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
