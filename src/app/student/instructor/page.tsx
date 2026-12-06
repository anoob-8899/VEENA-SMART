"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { InstructorCard } from "@/components/ui/InstructorCard";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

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
    reviews: Array<{ id: string; rating: number; comment: string; createdAt: string }>;
  };
}

export default function StudentInstructorPage() {
  const [data, setData] = useState<StudentInstructorPayload | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchInstructorData() {
    const res = await fetch("/api/student/dashboard");
    if (!res.ok) throw new Error("Failed to load instructor details.");
    return (await res.json()) as StudentInstructorPayload;
  }

  async function load() {
    setLoading(true);
    try {
      setData(await fetchInstructorData());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchInstructorData()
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
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setFeedbackMsg(json.error || "Unable to submit review.");
      return;
    }
    setComment("");
    setFeedbackMsg("Thank you! Your review has been submitted.");
    load();
  }

  if (loading) return <LoadingState />;
  if (error || !data) return <ErrorState message={error ?? "Error"} onRetry={load} />;

  const inst = data.student.assignedInstructor;
  if (!inst) {
    return (
      <EmptyState
        title="No Instructor Assigned Yet"
        description="Your instructor will be assigned by the Veena Driving School office after registration approval."
      />
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-light text-[#102B50]">My Instructor & Reviews</h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4">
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
        </div>

        <div className="lg:col-span-8 space-y-5">
          <form onSubmit={submitReview} className="veena-card p-6 space-y-4">
            <h2 className="text-base font-medium text-[#102B50]">Rate & Review Your Instructor</h2>
            <p className="text-xs text-[#4E607A]">
              Only students who have attended an eligible session can submit one review per period.
            </p>
            {feedbackMsg && (
              <div className="rounded-xl bg-[#E6F0FD]/80 border border-[#1E5BB8]/20 px-4 py-2.5 text-xs font-semibold text-[#102B50]">
                {feedbackMsg}
              </div>
            )}

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1"
                  aria-label={`Rate ${star} stars`}
                >
                  <Star
                    className={`h-6 w-6 transition ${
                      star <= rating ? "fill-[#C48A20] text-[#C48A20]" : "text-[#7C8CA3]/40"
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-semibold text-[#102B50] ml-2">{rating} / 5</span>
            </div>

            <textarea
              required
              minLength={5}
              rows={3}
              placeholder="Share your learning experience..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full px-3.5 py-2.5 veena-input text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2.5 veena-btn-primary text-xs font-semibold"
            >
              Submit Review
            </button>
          </form>

          <div className="veena-card p-6 space-y-3">
            <h2 className="text-base font-medium text-[#102B50]">
              Recent Reviews ({inst.reviews.length})
            </h2>
            {inst.reviews.length === 0 ? (
              <p className="text-xs text-[#4E607A]">No reviews yet.</p>
            ) : (
              inst.reviews.map((r) => (
                <div key={r.id} className="rounded-2xl bg-white/60 border border-white/80 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#102B50]">
                    <span>{r.student.user.fullName}</span>
                    <span className="text-[#C48A20]">{r.rating} ★</span>
                  </div>
                  <p className="text-[#4E607A]">{r.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
