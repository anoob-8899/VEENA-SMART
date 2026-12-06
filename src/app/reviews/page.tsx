import { Star } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const reviews = await prisma.instructorReview
    .findMany({
      where: { isModerated: false },
      orderBy: { createdAt: "desc" },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        instructor: { include: { user: { select: { fullName: true } } } },
      },
    })
    .catch(() => []);

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNav />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-12 w-full space-y-8">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">
            Student Feedback
          </span>
          <h1 className="text-3xl font-light text-[#102B50] mt-1">Instructor Ratings & Reviews</h1>
          <p className="text-sm text-[#4E607A] mt-2">
            Reviews can only be submitted by students who have attended an eligible training session.
          </p>
        </div>

        {reviews.length === 0 ? (
          <div className="veena-card p-10 text-center text-sm text-[#4E607A]">
            No student reviews published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {reviews.map((rev) => (
              <div key={rev.id} className="veena-card veena-card-hover p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#102B50]">{rev.student.user.fullName}</p>
                    <p className="text-xs text-[#4E607A]">
                      Instructor: {rev.instructor.user.fullName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-[#C48A20]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-[#102B50] leading-relaxed">{rev.comment}</p>
                {rev.adminResponse && (
                  <p className="text-xs bg-[#E6F0FD]/70 text-[#102B50] p-3 rounded-xl">
                    <strong>Office Response:</strong> {rev.adminResponse}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
