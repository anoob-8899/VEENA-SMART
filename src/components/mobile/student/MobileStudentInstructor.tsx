"use client";

import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobileBottomSheet, MobilePageHeader } from "@/components/mobile/MobilePrimitives";

interface StudentInstructorPayload {
  student: {
    assignedInstructor?: {
      id: string;
      instructorCode: string;
      experienceYears: number;
      vehicleCategories: string[];
      specialisations: string[];
      bio: string;
      ratingAverage: number;
      reviewCount: number;
      user: { fullName: string; avatarUrl?: string | null };
      reviews: Array<{
        id: string;
        rating: number;
        comment: string;
        createdAt: string;
        student: { user: { fullName: string } };
      }>;
    } | null;
  };
}

export function MobileStudentInstructor() {
  const [data, setData] = useState<StudentInstructorPayload | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/dashboard");
      if (!res.ok) throw new Error("Failed to load instructor details.");
      setData((await res.json()) as StudentInstructorPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/student/dashboard")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load instructor details.");
        return (await res.json()) as StudentInstructorPayload;
      })
      .then((payload) => {
        if (active) setData(payload);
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

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.student.assignedInstructor) return;
    setFeedbackMsg(null);
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instructorId: data.student.assignedInstructor.id,
        rating,
        comment,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFeedbackMsg(json.error || "Unable to submit review.");
      return;
    }
    setComment("");
    setReviewOpen(false);
    setFeedbackMsg("Thank you! Your review has been submitted.");
    await load();
  }

  if (loading) return <LoadingState label="Loading instructor..." />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const inst = data.student.assignedInstructor;
  if (!inst) {
    return (
      <EmptyState
        title="No Instructor Assigned Yet"
        description="Your instructor will be assigned by the office after registration approval."
      />
    );
  }

  return (
    <div className="space-y-4" data-testid="mobile-student-instructor">
      <MobilePageHeader
        title="My Instructor"
        subtitle={`${inst.instructorCode} • ${inst.experienceYears} yrs experience`}
        action={
          <button
            type="button"
            onClick={() => setReviewOpen(true)}
            className="w-full min-h-[42px] veena-btn-primary text-xs font-semibold"
          >
            Rate &amp; Review Instructor
          </button>
        }
      />

      {feedbackMsg && (
        <div className="rounded-2xl bg-[#E6F0FD]/85 border border-[#1E5BB8]/25 px-4 py-2.5 text-xs font-semibold text-[#102B50]">
          {feedbackMsg}
        </div>
      )}

      <InstructorCard
        instructor={{
          id: inst.id,
          instructorCode: inst.instructorCode,
          fullName: inst.user.fullName,
          avatarUrl: inst.user.avatarUrl,
          experienceYears: inst.experienceYears,
          vehicleCategories: inst.vehicleCategories,
          specialisations: inst.specialisations,
          bio: inst.bio,
          ratingAverage: inst.ratingAverage,
          reviewCount: inst.reviewCount,
        }}
      />

      <div className="veena-card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#102B50]">
          Recent Reviews ({inst.reviews.length})
        </h2>
        {inst.reviews.length === 0 ? (
          <p className="text-xs text-[#4E607A]">No reviews yet.</p>
        ) : (
          inst.reviews.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl bg-white/75 border border-white p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between font-semibold text-[#102B50]">
                <span>{r.student.user.fullName}</span>
                <span className="text-[#C48A20]">{r.rating} ★</span>
              </div>
              <p className="text-[#4E607A]">{r.comment}</p>
            </div>
          ))
        )}
      </div>

      <MobileBottomSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Rate Your Instructor"
        subtitle={inst.user.fullName}
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="p-1.5"
                aria-label={`Rate ${star} stars`}
              >
                <Star
                  className={`h-7 w-7 ${
                    star <= rating ? "fill-[#C48A20] text-[#C48A20]" : "text-[#7C8CA3]/40"
                  }`}
                />
              </button>
            ))}
            <span className="text-xs font-semibold text-[#102B50] ml-1">{rating} / 5</span>
          </div>
          <textarea
            required
            minLength={5}
            rows={4}
            placeholder="Share your learning experience..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full px-3.5 py-2.5 veena-input text-sm"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] veena-btn-primary text-xs font-semibold"
          >
            Submit Review
          </button>
        </form>
      </MobileBottomSheet>
    </div>
  );
}
