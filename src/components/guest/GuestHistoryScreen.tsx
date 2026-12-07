"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CreditCard,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useGuestApp } from "./GuestAppContext";
import type { GuestBookingRecord } from "@/lib/guest-types";
import { formatIstReadableDate, formatTime12h, getIstDateKey } from "@/lib/timezone";
import { StatusBadge } from "@/components/ui/StatusBadge";

type HistoryCategory = "upcoming" | "completed" | "cancelled";

function getDisplayBookingStatus(booking: GuestBookingRecord): string {
  if (
    booking.reservationState === "EXPIRED" ||
    (booking.status === "CANCELLED" && booking.cancelledReason === "EXPIRED_UNPAID_RESERVATION")
  ) {
    return "EXPIRED";
  }
  return booking.status;
}

function categorizeBooking(
  booking: GuestBookingRecord,
  todayKey: string
): HistoryCategory {
  if (booking.status === "CANCELLED" || booking.reservationState === "EXPIRED") {
    return "cancelled";
  }
  if (booking.status === "COMPLETED") return "completed";
  const dateKey = getIstDateKey(booking.scheduledDate);
  if (dateKey < todayKey) return "completed";
  return "upcoming";
}

function getPaymentStatusSummary(booking: GuestBookingRecord): {
  label: string;
  badgeStatus: string;
} {
  const activePayment = booking.payments?.find((p) => p.status === "PAID" || p.status === "PENDING");
  if (activePayment?.status === "PAID") {
    return { label: "Paid", badgeStatus: "PAID" };
  }
  if (activePayment?.status === "PENDING") {
    return { label: "Pending Verification", badgeStatus: "PENDING" };
  }
  const refunded = booking.payments?.find((p) => p.status === "REFUNDED");
  if (refunded) {
    return { label: "Refunded", badgeStatus: "REFUNDED" };
  }
  return { label: "Payment Pending", badgeStatus: "PENDING" };
}

function formatTrackLabel(sessionType: string): string {
  if (sessionType === "H_PRACTICE") return "H Practice Track";
  if (sessionType === "ROAD_PRACTICE") return "Road Practice";
  return sessionType.replace(/_/g, " ");
}

export function GuestHistoryScreen() {
  const {
    sessionBookings,
    loadingSessionBookings,
    selectedHistoryCode,
    openHistoryDetail,
    addVerifiedBooking,
    cancelUnpaidReservation,
    resumePaymentForBooking,
    refreshSessionBookings,
    startNewBooking,
    goBack,
  } = useGuestApp();

  const [category, setCategory] = useState<HistoryCategory>("upcoming");
  const [showFindForm, setShowFindForm] = useState(false);
  const [lookupCode, setLookupCode] = useState("");
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const todayKey = getIstDateKey();

  const grouped = useMemo(() => {
    const map: Record<HistoryCategory, GuestBookingRecord[]> = {
      upcoming: [],
      completed: [],
      cancelled: [],
    };
    for (const b of sessionBookings) {
      map[categorizeBooking(b, todayKey)].push(b);
    }
    return map;
  }, [sessionBookings, todayKey]);

  const selectedBooking = selectedHistoryCode
    ? sessionBookings.find((b) => b.bookingCode === selectedHistoryCode) ?? null
    : null;

  async function handleFindBooking(e: React.FormEvent) {
    e.preventDefault();
    if (lookupLoading) return;
    setLookupError(null);
    setLookupLoading(true);
    try {
      const res = await fetch("/api/guest/bookings/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: lookupCode.trim(),
          phone: lookupPhone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.booking) {
        setLookupError(json.error ?? "No booking matched that reference and mobile number.");
        return;
      }
      addVerifiedBooking(json.booking);
      setShowFindForm(false);
      setLookupCode("");
      setLookupPhone("");
      openHistoryDetail(json.booking.bookingCode);
    } catch {
      setLookupError("Unable to verify booking right now. Please try again.");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleRefreshList() {
    setRefreshing(true);
    await refreshSessionBookings();
    setRefreshing(false);
  }

  // Dedicated Booking Detail View
  if (selectedHistoryCode) {
    if (!selectedBooking) {
      return (
        <div className="space-y-5 veena-guest-fade max-w-2xl mx-auto">
          <button
            type="button"
            onClick={goBack}
            className="hidden md:inline-flex min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#102B50]/12 text-[15px] font-semibold text-[#102B50] items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Previous Bookings</span>
          </button>

          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-7 text-center space-y-4">
            <h1 className="text-[22px] font-bold text-[#102B50]">
              Verification needed to view {selectedHistoryCode}
            </h1>
            <p className="text-[15px] text-[#4E607A] max-w-md mx-auto">
              For your privacy, please verify your booking reference code and mobile number.
            </p>
            <button
              type="button"
              onClick={() => openHistoryDetail(null)}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold"
            >
              Return to Previous Bookings
            </button>
          </div>
        </div>
      );
    }

    const paymentInfo = getPaymentStatusSummary(selectedBooking);
    const displayStatus = getDisplayBookingStatus(selectedBooking);
    const hasSubmittedPayment = (selectedBooking.payments ?? []).some(
      (p) => p.status === "PAID" || p.status === "PENDING"
    );
    const canPayNow =
      !hasSubmittedPayment &&
      selectedBooking.status !== "CANCELLED" &&
      selectedBooking.status !== "COMPLETED" &&
      selectedBooking.reservationState !== "EXPIRED" &&
      getIstDateKey(selectedBooking.scheduledDate) >= todayKey;

    return (
      <div className="space-y-5 veena-guest-fade max-w-2xl mx-auto">
        <div className="hidden md:flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goBack}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/40 text-[15px] font-semibold text-[#102B50] inline-flex items-center gap-2 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Previous Bookings</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRefreshList()}
            disabled={refreshing}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F0F5FC] text-[#102B50] text-[14px] font-semibold inline-flex items-center gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh status</span>
          </button>
        </div>

        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#102B50]/8">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
                Booking reference
              </p>
              <h1 className="text-[24px] font-extrabold text-[#102B50] mt-0.5">
                {selectedBooking.bookingCode}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={displayStatus} />
              {selectedBooking.queuePosition && (
                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#9B6B16] text-[12px] font-semibold">
                  Queue #{selectedBooking.queuePosition}
                </span>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[15px]">
            <div>
              <dt className="text-[13px] font-semibold text-[#4E607A]">Practice track</dt>
              <dd className="font-bold text-[#102B50] mt-0.5">
                {formatTrackLabel(selectedBooking.sessionType)}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] font-semibold text-[#4E607A]">Date &amp; time</dt>
              <dd className="font-bold text-[#102B50] mt-0.5">
                {formatIstReadableDate(selectedBooking.scheduledDate)} •{" "}
                {formatTime12h(selectedBooking.startTime)} –{" "}
                {formatTime12h(selectedBooking.endTime)}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] font-semibold text-[#4E607A]">Guest name</dt>
              <dd className="font-semibold text-[#102B50] mt-0.5">
                {selectedBooking.guestName ?? "Guest"}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] font-semibold text-[#4E607A]">Instructor</dt>
              <dd className="font-semibold text-[#102B50] mt-0.5">
                {selectedBooking.instructor?.user.fullName ?? "Assigned by Office"}
              </dd>
            </div>
            {selectedBooking.vehicle && (
              <div>
                <dt className="text-[13px] font-semibold text-[#4E607A]">Assigned vehicle</dt>
                <dd className="font-semibold text-[#102B50] mt-0.5">
                  {selectedBooking.vehicle.makeModel} ({selectedBooking.vehicle.registrationNumber})
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[13px] font-semibold text-[#4E607A]">Payment status</dt>
              <dd className="font-semibold text-[#102B50] mt-0.5 flex items-center gap-2 flex-wrap">
                <span>{paymentInfo.label}</span>
                <StatusBadge status={paymentInfo.badgeStatus} />
              </dd>
            </div>
          </dl>

          {selectedBooking.payments && selectedBooking.payments.length > 0 && (
            <div className="pt-4 border-t border-[#102B50]/8 space-y-2.5">
              <h2 className="text-[15px] font-bold text-[#102B50]">Payment receipts</h2>
              {selectedBooking.payments.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-[#F0F5FC] border border-[#102B50]/10 p-4 flex flex-wrap items-center justify-between gap-2 text-[14px]"
                >
                  <div>
                    <p className="font-bold text-[#102B50]">{p.receiptNumber}</p>
                    <p className="text-[#4E607A]">
                      ₹{p.amountPaid} • {p.paymentMethod.replace(/_/g, " ")}
                      {p.transactionRef ? ` • Ref: ${p.transactionRef}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          )}

          {canPayNow && (
            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={() => resumePaymentForBooking(selectedBooking)}
                className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition"
              >
                <CreditCard className="h-5 w-5" />
                <span>Complete payment now</span>
              </button>
              <button
                type="button"
                disabled={cancellingCode === selectedBooking.bookingCode}
                onClick={async () => {
                  setCancellingCode(selectedBooking.bookingCode);
                  await cancelUnpaidReservation(selectedBooking.bookingCode);
                  setCancellingCode(null);
                }}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-white border border-[#102B50]/15 hover:border-red-300 text-[#B83B37] text-[15px] font-semibold transition disabled:opacity-60"
              >
                {cancellingCode === selectedBooking.bookingCode
                  ? "Cancelling reservation..."
                  : "Cancel unpaid reservation"}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeList = grouped[category];

  return (
    <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
      {/* Screen Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#102B50]">
            Previous Bookings
          </h1>
          <p className="text-[16px] text-[#4E607A]">
            View your verified guest reservations and payment status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowFindForm((v) => !v);
            setLookupError(null);
          }}
          data-testid="guest-find-booking-toggle"
          className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white border border-[#102B50]/15 hover:border-[#1E5BB8]/45 text-[#102B50] text-[15px] font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition"
        >
          <Search className="h-4 w-4 text-[#1E5BB8]" />
          <span>{showFindForm ? "Close lookup" : "Find a booking"}</span>
        </button>
      </div>

      {/* Secure Booking Retrieval Form (Shown on demand or when no bookings in session) */}
      {(showFindForm || (!loadingSessionBookings && sessionBookings.length === 0)) && (
        <form
          onSubmit={handleFindBooking}
          className="rounded-3xl bg-white border border-[#102B50]/12 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#102B50]">
                Verify a booking
              </h2>
              <p className="text-[14px] text-[#4E607A]">
                Enter both your booking reference code and the mobile number used during booking.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="lookup-booking-code"
                className="block text-[14px] font-semibold text-[#102B50]"
              >
                Booking reference
              </label>
              <input
                id="lookup-booking-code"
                type="text"
                required
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="e.g., BK-2026-..."
                className="w-full h-[52px] rounded-2xl bg-[#F0F5FC] border border-[#102B50]/15 px-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] focus:outline-none focus:bg-white focus:border-[#1E5BB8]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lookup-mobile"
                className="block text-[14px] font-semibold text-[#102B50]"
              >
                Mobile number
              </label>
              <input
                id="lookup-mobile"
                type="tel"
                inputMode="tel"
                required
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full h-[52px] rounded-2xl bg-[#F0F5FC] border border-[#102B50]/15 px-4 text-[16px] text-[#102B50] placeholder:text-[#7C8CA3] focus:outline-none focus:bg-white focus:border-[#1E5BB8]"
              />
            </div>
          </div>

          {lookupError && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-[14px] font-medium text-[#9E2E2B] flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{lookupError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={lookupLoading}
            className="w-full sm:w-auto min-h-[50px] px-6 py-3 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{lookupLoading ? "Checking..." : "Find booking"}</span>
          </button>
        </form>
      )}

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Booking categories"
        className="grid grid-cols-3 gap-2 bg-[#F0F5FC] p-1.5 rounded-2xl border border-[#102B50]/10"
      >
        {(
          [
            { key: "upcoming", label: "Upcoming" },
            { key: "completed", label: "Completed" },
            { key: "cancelled", label: "Cancelled" },
          ] as Array<{ key: HistoryCategory; label: string }>
        ).map((item) => {
          const active = category === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(item.key)}
              className={`min-h-[46px] px-2 py-2 rounded-xl text-[14px] sm:text-[15px] transition ${
                active
                  ? "bg-white text-[#102B50] font-bold shadow-[0_1px_4px_rgba(16,43,80,0.08)]"
                  : "text-[#4E607A] font-semibold hover:text-[#102B50]"
              }`}
            >
              {item.label} ({grouped[item.key].length})
            </button>
          );
        })}
      </div>

      {/* Booking List */}
      {loadingSessionBookings ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-32 rounded-3xl bg-white border border-[#102B50]/10 animate-pulse" />
          <div className="h-32 rounded-3xl bg-white border border-[#102B50]/10 animate-pulse" />
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-8 text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-[#F0F5FC] text-[#1E5BB8] flex items-center justify-center mx-auto">
            <History className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[19px] font-bold text-[#102B50]">
              {sessionBookings.length === 0
                ? "No guest bookings found on this device"
                : `No ${category} bookings`}
            </h2>
            <p className="text-[15px] text-[#4E607A] max-w-md mx-auto">
              {sessionBookings.length === 0
                ? "Book a new practice session or use Find a booking above with your reference code and mobile number."
                : `You do not have any ${category} guest bookings right now.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => startNewBooking()}
            className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] text-white text-[16px] font-semibold inline-flex items-center gap-2 transition"
          >
            <Calendar className="h-5 w-5" />
            <span>Book a practice session</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {activeList.map((booking) => {
            const paymentInfo = getPaymentStatusSummary(booking);
            return (
              <div
                key={booking.id}
                className="rounded-3xl bg-white border border-[#102B50]/12 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold uppercase tracking-wide text-[#4E607A]">
                      {booking.bookingCode}
                    </p>
                    <h2 className="text-[18px] font-bold text-[#102B50] mt-0.5">
                      {formatTrackLabel(booking.sessionType)}
                    </h2>
                  </div>
                  <StatusBadge status={getDisplayBookingStatus(booking)} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] text-[#4E607A]">
                  <span>
                    {formatIstReadableDate(booking.scheduledDate)} •{" "}
                    {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
                  </span>
                  <span className="text-[14px] font-semibold text-[#102B50]">
                    Payment: {paymentInfo.label}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openHistoryDetail(booking.bookingCode)}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#F0F5FC] hover:bg-[#E6F0FD] border border-[#102B50]/10 text-[#102B50] text-[15px] font-semibold transition"
                >
                  View details
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
