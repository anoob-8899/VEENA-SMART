"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { ErrorState } from "@/components/ui/CommonStates";
import { AttendanceCardSkeleton } from "@/components/attendance/AttendanceCardSkeleton";
import { DigitalAttendanceCard } from "@/components/attendance/DigitalAttendanceCard";
import {
  fetchMyAttendanceCard,
  type AttendanceCardPayload,
} from "@/lib/portal/attendance";

export function DesktopStudentAttendance() {
  const [card, setCard] = useState<AttendanceCardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCard(await fetchMyAttendanceCard());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load attendance card."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMyAttendanceCard()
      .then((data) => {
        if (active) setCard(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load attendance card."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className="space-y-5 max-w-[920px]"
      data-testid="desktop-student-attendance"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">
            My Digital Attendance Card
          </h1>
          <p className="text-sm text-[#4E607A]">
            Official record of your completed driving classes, remaining classes, and driving test date.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E6F0FD] border border-[#CFE1FB] text-xs font-semibold text-[#102B50] self-start sm:self-auto">
          <Lock className="h-3.5 w-3.5 text-[#1E5BB8]" />
          Read-Only Official Card
        </span>
      </div>

      {loading ? (
        <AttendanceCardSkeleton />
      ) : error || !card ? (
        <ErrorState
          message={error ?? "Unable to load your attendance card."}
          onRetry={load}
        />
      ) : (
        <DigitalAttendanceCard card={card} readOnly />
      )}
    </div>
  );
}
