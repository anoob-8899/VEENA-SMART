"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Search,
  ShieldCheck,
  User,
} from "lucide-react";

interface SlotItem {
  startTime: string;
  endTime: string;
  hPractice: {
    capacity: number;
    bookedCount: number;
    availableSpots: number;
    waitingCount: number;
    occupied: boolean;
  };
  roadPractice: {
    capacity: number;
    bookedCount: number;
    availableSpots: number;
    occupied: boolean;
  };
}

interface PracticeSessionItem {
  id: string;
  sessionCode: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  availableSpots: number;
  practiceType: { name: string; sessionType: "H_PRACTICE" | "ROAD_PRACTICE" };
  instructor: { id: string; instructorCode: string; user: { fullName: string } };
  vehicle?: { registrationNumber: string; makeModel: string } | null;
}

interface InstructorItem {
  id: string;
  instructorCode: string;
  experienceYears: number;
  vehicleCategories: string[];
  user: { fullName: string };
}

interface CourseItem {
  id: string;
  code: string;
  name: string;
  vehicleCategory: string;
  durationDays: number;
  hPracticeSessions: number;
  roadPracticeSessions: number;
  feeAmount: number;
}

interface SlotsPayload {
  date: string;
  capacities: { H_PRACTICE: number; ROAD_PRACTICE: number };
  fees: { H_PRACTICE: number; ROAD_PRACTICE: number };
  slots: SlotItem[];
  practiceSessions: PracticeSessionItem[];
  instructors: InstructorItem[];
  courses: CourseItem[];
  paymentGateway: {
    onlineGatewayConfigured: boolean;
    supportedMethods: string[];
  };
}

interface GuestBookingResult {
  id: string;
  bookingCode: string;
  guestName: string | null;
  guestPhone: string | null;
  guestEmail: string | null;
  sessionType: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  dailyStatus: string;
  queuePosition: number | null;
  instructor?: { user: { fullName: string } } | null;
  vehicle?: { registrationNumber: string; makeModel: string } | null;
  payments?: Array<{
    id: string;
    receiptNumber: string;
    amountPaid: number;
    paymentMethod: string;
    transactionRef: string | null;
    status: string;
    paymentDate: string;
  }>;
}

export function GuestPortalClient() {
  const [tab, setTab] = useState<"book" | "lookup">("book");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionType, setSessionType] = useState<"H_PRACTICE" | "ROAD_PRACTICE">("H_PRACTICE");
  const [slotsData, setSlotsData] = useState<SlotsPayload | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<{ startTime: string; endTime: string } | null>(
    null
  );
  const [selectedPracticeSessionId, setSelectedPracticeSessionId] = useState<string>("");
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [notes, setNotes] = useState("");

  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<GuestBookingResult | null>(null);
  const [bookingFee, setBookingFee] = useState<number>(500);

  // Payment step state
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI");
  const [transactionRef, setTransactionRef] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<{
    receiptNumber: string;
    amountPaid: number;
    paymentMethod: string;
    transactionRef: string | null;
    status: string;
  } | null>(null);

  // Lookup state
  const [lookupCode, setLookupCode] = useState("");
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<GuestBookingResult | null>(null);

  const refreshSlots = useCallback(async (dateStr: string) => {
    const res = await fetch(`/api/guest/slots?date=${encodeURIComponent(dateStr)}`);
    const json = (await res.json()) as SlotsPayload & { error?: string };
    if (!res.ok) throw new Error(json.error ?? "Unable to load practice slots.");
    return json;
  }, []);

  useEffect(() => {
    let cancelled = false;
    refreshSlots(selectedDate)
      .then((json) => {
        if (cancelled) return;
        setSlotsData(json);
        setSlotsError(null);
        if (json.paymentGateway?.supportedMethods?.length > 0) {
          setPaymentMethod((prev) =>
            json.paymentGateway.supportedMethods.includes(prev)
              ? prev
              : json.paymentGateway.supportedMethods[0]
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSlotsError(err instanceof Error ? err.message : "Unable to load slots.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshSlots, selectedDate]);

  async function handleCreateGuestBooking(e: React.FormEvent) {
    e.preventDefault();
    setBookingError(null);
    if (!selectedSlot && !selectedPracticeSessionId) {
      setBookingError("Please select an available practice time slot.");
      return;
    }

    setSubmittingBooking(true);
    try {
      const ps = slotsData?.practiceSessions.find((p) => p.id === selectedPracticeSessionId);
      const res = await fetch("/api/guest/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          guestPhone,
          guestEmail,
          sessionType,
          scheduledDate: ps ? ps.scheduledDate.slice(0, 10) : selectedDate,
          startTime: ps ? ps.startTime : selectedSlot?.startTime,
          endTime: ps ? ps.endTime : selectedSlot?.endTime,
          instructorId: selectedInstructorId || undefined,
          practiceSessionId: selectedPracticeSessionId || undefined,
          notes: notes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBookingError(json.error ?? "Could not complete guest booking.");
        return;
      }
      setCreatedBooking(json.booking);
      setBookingFee(json.feeAmount ?? 500);
      setPaymentReceipt(null);
      setPaymentError(null);
      refreshSlots(selectedDate)
        .then((fresh) => setSlotsData(fresh))
        .catch(() => {});
    } catch {
      setBookingError("Network error while creating booking.");
    } finally {
      setSubmittingBooking(false);
    }
  }

  async function handleGuestPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!createdBooking) return;
    setPaymentError(null);
    setSubmittingPayment(true);
    try {
      const res = await fetch("/api/guest/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: createdBooking.bookingCode,
          guestPhone: createdBooking.guestPhone ?? guestPhone,
          amountPaid: bookingFee,
          paymentMethod,
          transactionRef,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPaymentError(json.error ?? "Could not submit payment.");
        return;
      }
      setPaymentReceipt(json.payment);
    } catch {
      setPaymentError("Network error while submitting payment.");
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/guest/bookings?bookingCode=${encodeURIComponent(lookupCode.trim())}&phone=${encodeURIComponent(lookupPhone.trim())}`
      );
      const json = await res.json();
      if (!res.ok) {
        setLookupError(json.error ?? "Booking not found.");
        return;
      }
      setLookupResult(json.booking);
    } catch {
      setLookupError("Unable to look up booking right now.");
    } finally {
      setLookupLoading(false);
    }
  }

  const supportedMethods = slotsData?.paymentGateway?.supportedMethods ?? [
    "UPI",
    "BANK_TRANSFER",
    "CARD",
    "CASH",
  ];

  return (
    <div className="space-y-8">
      {/* Guest Header Banner */}
      <div className="veena-panel p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F0FD] text-[#1E5BB8] text-xs font-semibold">
            <MapPin className="h-3.5 w-3.5" />
            Guest Mode • Changanassery, Kerala
          </span>
          <h1 className="text-2xl sm:text-3xl font-light text-[#102B50]">
            Public Slot Booking &amp; Driving School Information
          </h1>
          <p className="text-sm text-[#4E607A]">
            View live H-practice and road practice availability, book a session with your contact
            details, and complete payment verification without creating an account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab("book")}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
              tab === "book"
                ? "veena-btn-primary"
                : "veena-btn-secondary text-[#102B50]"
            }`}
          >
            Book Practice Slot
          </button>
          <button
            type="button"
            onClick={() => setTab("lookup")}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
              tab === "lookup"
                ? "veena-btn-primary"
                : "veena-btn-secondary text-[#102B50]"
            }`}
          >
            Check Booking Reference
          </button>
        </div>
      </div>

      {tab === "book" ? (
        createdBooking ? (
          /* Booking Confirmation & Payment Workflow */
          <div className="veena-panel p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Booking Reference Issued
                </span>
                <h2 className="text-2xl font-semibold text-[#102B50] mt-2">
                  {createdBooking.bookingCode}
                </h2>
                <p className="text-sm text-[#4E607A] mt-0.5">
                  Save this reference code and your phone number ({createdBooking.guestPhone}) to
                  track booking approval and payment verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatedBooking(null);
                  setPaymentReceipt(null);
                }}
                className="px-3.5 py-2 veena-btn-secondary text-xs font-semibold"
              >
                Book Another Session
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#F4F8FF] p-4 border border-[#102B50]/10 text-sm">
              <div>
                <p className="text-xs text-[#4E607A]">Guest Name</p>
                <p className="font-semibold text-[#102B50]">{createdBooking.guestName}</p>
              </div>
              <div>
                <p className="text-xs text-[#4E607A]">Session &amp; Status</p>
                <p className="font-semibold text-[#102B50]">
                  {createdBooking.sessionType.replace("_", " ")} • {createdBooking.status}
                  {createdBooking.queuePosition ? ` (Queue #${createdBooking.queuePosition})` : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#4E607A]">Date &amp; Time</p>
                <p className="font-semibold text-[#102B50]">
                  {createdBooking.scheduledDate.slice(0, 10)} • {createdBooking.startTime}-
                  {createdBooking.endTime}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#4E607A]">Assigned Instructor</p>
                <p className="font-semibold text-[#102B50]">
                  {createdBooking.instructor?.user.fullName ?? "Assigned by Office"}
                </p>
              </div>
            </div>

            {paymentReceipt ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                  <ShieldCheck className="h-5 w-5" />
                  Payment Submitted for Office Verification
                </div>
                <p className="text-sm text-emerald-900">
                  Receipt Number: <strong>{paymentReceipt.receiptNumber}</strong> • Amount:{" "}
                  <strong>INR {paymentReceipt.amountPaid}</strong> • Method:{" "}
                  <strong>{paymentReceipt.paymentMethod}</strong> • Status:{" "}
                  <strong>{paymentReceipt.status}</strong>
                </p>
                <p className="text-xs text-emerald-800">
                  Your payment will be verified by Veena Driving School office staff to confirm your
                  session slot.
                </p>
              </div>
            ) : (
              <form onSubmit={handleGuestPayment} className="space-y-4 border-t border-[#102B50]/10 pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#102B50] flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#1E5BB8]" />
                    Complete Session Payment
                  </h3>
                  <span className="text-base font-bold text-[#102B50]">INR {bookingFee}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full veena-input px-3.5 py-2.5 text-sm"
                    >
                      {supportedMethods.map((m) => (
                        <option key={m} value={m}>
                          {m.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                      {paymentMethod === "CASH"
                        ? "Office Counter Note (Optional)"
                        : "UPI / Transaction Reference"}
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      required={paymentMethod !== "CASH"}
                      placeholder={
                        paymentMethod === "CASH"
                          ? "Payable at Changanassery office"
                          : "e.g., UPI-4192837465"
                      }
                      className="w-full veena-input px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {paymentError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                    {paymentError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="w-full py-3 veena-btn-primary text-sm font-semibold disabled:opacity-60"
                >
                  {submittingPayment ? "Submitting Payment..." : `Submit Payment (INR ${bookingFee})`}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Slot Selection + Guest Booking Form */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 veena-panel p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#102B50]">
                    1. Choose Practice Type &amp; Slot
                  </h2>
                  <p className="text-xs text-[#4E607A]">
                    Live slot capacity for H-track and Road practice sessions
                  </p>
                </div>

                <input
                  type="date"
                  value={selectedDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => {
                    setLoadingSlots(true);
                    setSlotsError(null);
                    setSelectedDate(e.target.value);
                    setSelectedSlot(null);
                    setSelectedPracticeSessionId("");
                  }}
                  className="veena-input px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSessionType("H_PRACTICE");
                    setSelectedSlot(null);
                    setSelectedPracticeSessionId("");
                  }}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    sessionType === "H_PRACTICE"
                      ? "bg-[#E6F0FD] border-[#1E5BB8] text-[#102B50]"
                      : "bg-white border-[#102B50]/10 text-[#4E607A]"
                  }`}
                >
                  <p className="text-sm font-semibold">H Practice Track</p>
                  <p className="text-xs mt-0.5">
                    Fee: INR {slotsData?.fees.H_PRACTICE ?? 500} • Capacity:{" "}
                    {slotsData?.capacities.H_PRACTICE ?? 1}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSessionType("ROAD_PRACTICE");
                    setSelectedSlot(null);
                    setSelectedPracticeSessionId("");
                  }}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    sessionType === "ROAD_PRACTICE"
                      ? "bg-[#E6F0FD] border-[#1E5BB8] text-[#102B50]"
                      : "bg-white border-[#102B50]/10 text-[#4E607A]"
                  }`}
                >
                  <p className="text-sm font-semibold">Road Practice</p>
                  <p className="text-xs mt-0.5">
                    Fee: INR {slotsData?.fees.ROAD_PRACTICE ?? 600} • Capacity:{" "}
                    {slotsData?.capacities.ROAD_PRACTICE ?? 3}
                  </p>
                </button>
              </div>

              {loadingSlots ? (
                <div className="py-8 text-center text-sm text-[#4E607A]">Loading available slots...</div>
              ) : slotsError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
                  {slotsError}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {slotsData?.slots.map((slot) => {
                    const info =
                      sessionType === "H_PRACTICE" ? slot.hPractice : slot.roadPractice;
                    const isSelected =
                      !selectedPracticeSessionId &&
                      selectedSlot?.startTime === slot.startTime &&
                      selectedSlot?.endTime === slot.endTime;
                    const disabled = sessionType === "ROAD_PRACTICE" && info.occupied;

                    return (
                      <button
                        key={`${slot.startTime}-${slot.endTime}`}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setSelectedPracticeSessionId("");
                          setSelectedSlot({ startTime: slot.startTime, endTime: slot.endTime });
                        }}
                        className={`p-3.5 rounded-xl border text-left transition ${
                          isSelected
                            ? "bg-[#102B50] text-white border-[#102B50]"
                            : disabled
                              ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed"
                              : "bg-white border-[#102B50]/10 hover:border-[#1E5BB8]/40 text-[#102B50]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" />
                            {slot.startTime} – {slot.endTime}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              isSelected
                                ? "bg-white/20 text-white"
                                : info.occupied
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {info.occupied
                              ? sessionType === "H_PRACTICE"
                                ? "Queue Open"
                                : "Full"
                              : `${info.availableSpots} open`}
                          </span>
                        </div>
                        <p className={`text-xs mt-1 ${isSelected ? "text-white/80" : "text-[#4E607A]"}`}>
                          {info.bookedCount}/{info.capacity} booked
                          {sessionType === "H_PRACTICE" && slot.hPractice.waitingCount > 0
                            ? ` • ${slot.hPractice.waitingCount} waiting`
                            : ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <form onSubmit={handleCreateGuestBooking} className="lg:col-span-5 veena-panel p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#102B50]">
                2. Enter Your Contact Details
              </h2>
              <p className="text-xs text-[#4E607A]">
                No account creation required. Your booking reference will be linked to your name and
                mobile number.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#4E607A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full veena-input pl-10 pr-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full veena-input px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full veena-input px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                  Preferred Instructor (Optional)
                </label>
                <select
                  value={selectedInstructorId}
                  onChange={(e) => setSelectedInstructorId(e.target.value)}
                  className="w-full veena-input px-3.5 py-2.5 text-sm"
                >
                  <option value="">Auto-assign available instructor</option>
                  {slotsData?.instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.user.fullName} ({inst.vehicleCategories.join(", ")})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#102B50] mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any learner licence or practice preference"
                  className="w-full veena-input px-3.5 py-2.5 text-sm"
                />
              </div>

              {bookingError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                  {bookingError}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingBooking}
                className="w-full py-3 veena-btn-primary text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submittingBooking ? "Creating Booking..." : "Book Practice Session"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        )
      ) : (
        /* Guest Booking Lookup */
        <div className="veena-panel p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#102B50]">
              Check Your Guest Booking &amp; Payment Status
            </h2>
            <p className="text-xs text-[#4E607A] mt-0.5">
              Enter your booking reference code and the mobile number used at booking time.
            </p>
          </div>

          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder="Booking Code (e.g. BK-2026-...)"
              className="veena-input px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              required
              value={lookupPhone}
              onChange={(e) => setLookupPhone(e.target.value)}
              placeholder="Mobile Number"
              className="veena-input px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="veena-btn-primary px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Search className="h-4 w-4" />
              {lookupLoading ? "Checking..." : "Check Status"}
            </button>
          </form>

          {lookupError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
              {lookupError}
            </div>
          )}

          {lookupResult && (
            <div className="rounded-2xl bg-[#F4F8FF] border border-[#102B50]/10 p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="font-bold text-[#102B50] text-base">{lookupResult.bookingCode}</p>
                <span className="px-2.5 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-xs font-semibold">
                  {lookupResult.status}
                  {lookupResult.queuePosition ? ` • Queue #${lookupResult.queuePosition}` : ""}
                </span>
              </div>
              <p className="text-[#4E607A]">
                {lookupResult.guestName} • {lookupResult.sessionType.replace("_", " ")} on{" "}
                {lookupResult.scheduledDate.slice(0, 10)} ({lookupResult.startTime}–
                {lookupResult.endTime})
              </p>
              <p className="text-xs text-[#4E607A]">
                Instructor: {lookupResult.instructor?.user.fullName ?? "Assigned by Office"}
                {lookupResult.vehicle ? ` • Vehicle: ${lookupResult.vehicle.registrationNumber}` : ""}
              </p>
              {lookupResult.payments && lookupResult.payments.length > 0 ? (
                <div className="pt-2 border-t border-[#102B50]/10 space-y-1">
                  {lookupResult.payments.map((p) => (
                    <p key={p.id} className="text-xs text-[#102B50]">
                      Receipt <strong>{p.receiptNumber}</strong>: INR {p.amountPaid} (
                      {p.paymentMethod}) — <strong>{p.status}</strong>
                    </p>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCreatedBooking(lookupResult);
                    setBookingFee(
                      lookupResult.sessionType === "H_PRACTICE"
                        ? slotsData?.fees.H_PRACTICE ?? 500
                        : slotsData?.fees.ROAD_PRACTICE ?? 600
                    );
                    setTab("book");
                  }}
                  className="px-3.5 py-2 veena-btn-primary text-xs font-semibold"
                >
                  Complete Payment Now
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Links to Public School Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/courses" className="veena-card veena-card-hover p-5 no-underline">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">Programs</p>
          <p className="text-base font-semibold text-[#102B50] mt-1">Browse Driving Courses</p>
          <p className="text-xs text-[#4E607A] mt-1">
            View LMV, Two-Wheeler, and combined course details &amp; fee structure.
          </p>
        </Link>
        <Link href="/instructors" className="veena-card veena-card-hover p-5 no-underline">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">Team</p>
          <p className="text-base font-semibold text-[#102B50] mt-1">Meet Our Instructors</p>
          <p className="text-xs text-[#4E607A] mt-1">
            Explore certified trainers, vehicle categories, and verified student ratings.
          </p>
        </Link>
        <Link href="/contact" className="veena-card veena-card-hover p-5 no-underline">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1E5BB8]">Office</p>
          <p className="text-base font-semibold text-[#102B50] mt-1 flex items-center gap-1.5">
            <CalendarCheck className="h-4 w-4 text-[#1E5BB8]" />
            Contact Veena Office
          </p>
          <p className="text-xs text-[#4E607A] mt-1">
            Need a permanent Student ID or document assistance? Visit Changanassery office.
          </p>
        </Link>
      </div>
    </div>
  );
}
