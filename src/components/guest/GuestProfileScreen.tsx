"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Info,
  LogOut,
  Mail,
  MapPin,
  MessageSquareQuote,
  Phone,
  Shield,
  Star,
  Trash2,
  User,
  Users,
  Compass,
} from "lucide-react";
import { useGuestApp } from "./GuestAppContext";
import { EightTrackIcon, HTrackIcon, RoadTrackIcon } from "./GuestTrackIcons";
import type { GuestProfileView } from "@/lib/guest-types";
import { getOptimizedAvatarUrl } from "@/lib/portal/student-profile-card";
import { normalizeContactPhone } from "@/lib/portal/phone";

interface MenuItemConfig {
  view?: GuestProfileView;
  href?: string;
  label: string;
  subtitle?: string;
  icon: ReactNode;
}

export function GuestProfileScreen() {
  const {
    initialData,
    profileView,
    openProfileView,
    goBack,
    guestProfile,
    sessionBookings,
    clearGuestSession,
    startNewBooking,
  } = useGuestApp();

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearedMsg, setClearedMsg] = useState(false);

  const contact = initialData.schoolContact;

  async function handleClearSession() {
    setClearing(true);
    await clearGuestSession();
    setClearing(false);
    setConfirmClear(false);
    setClearedMsg(true);
  }

  function renderSubHeader(title: string, subtitle?: string) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={goBack}
          className="hidden md:inline-flex min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/40 text-[15px] font-semibold text-[#102B50] items-center gap-2 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Profile</span>
        </button>

        <div className="space-y-1">
          <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[16px] text-[#4E607A] leading-relaxed">{subtitle}</p>
          )}
        </div>
      </div>
    );
  }

  // Dedicated Sub-Screens
  if (profileView === "about") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "About Veena Driving School",
          contact.location
        )}
        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-4">
          <p className="text-[16px] text-[#102B50] leading-[1.7]">{contact.aboutSummary}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl bg-[#F0F5FC] p-4 space-y-1">
              <p className="text-[15px] font-bold text-[#102B50]">Structured H-Practice</p>
              <p className="text-[14px] text-[#4E607A]">
                Managed track slots and transparent queue visibility.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F0F5FC] p-4 space-y-1">
              <p className="text-[15px] font-bold text-[#102B50]">Qualified Instructors</p>
              <p className="text-[14px] text-[#4E607A]">
                Patient guidance across LMV and Two-Wheeler categories.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F0F5FC] p-4 space-y-1">
              <p className="text-[15px] font-bold text-[#102B50]">Office Accountability</p>
              <p className="text-[14px] text-[#4E607A]">
                Verified receipts, attendance, and training records.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (profileView === "courses") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Driving Courses",
          "Official training programs and published fees at Veena Driving School."
        )}

        {initialData.courses.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-7 text-center text-[16px] text-[#4E607A]">
            No active courses are currently published. Please contact our Changanassery office.
          </div>
        ) : (
          <div className="space-y-4">
            {initialData.courses.map((course) => (
              <div
                key={course.id}
                className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-[#E6F0FD] text-[#102B50] text-[13px] font-semibold">
                    {course.vehicleCategory.replace(/_/g, " ")}
                  </span>
                  <span className="text-[14px] font-semibold text-[#4E607A]">
                    {course.durationDays} days
                  </span>
                </div>

                <div>
                  <h2 className="text-[20px] font-bold text-[#102B50]">{course.name}</h2>
                  <p className="text-[15px] text-[#4E607A] mt-1.5 leading-relaxed">
                    {course.description}
                  </p>
                </div>

                <ul className="space-y-2 text-[15px] text-[#102B50]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                    <span>{course.hPracticeSessions} H-Practice Track Sessions</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#1E5BB8] shrink-0" />
                    <span>{course.roadPracticeSessions} Road-Practice Sessions</span>
                  </li>
                </ul>

                <div className="pt-4 border-t border-[#102B50]/8 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-[13px] text-[#4E607A]">Course fee</p>
                    <p className="text-[22px] font-extrabold text-[#102B50]">
                      ₹{course.feeAmount.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openProfileView("contact")}
                    className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#1E5BB8] hover:bg-[#102B50] text-white text-[15px] font-semibold transition"
                  >
                    Inquire at office
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (profileView === "instructors") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Our Instructors",
          "Active driving instructors at Veena Driving School."
        )}

        {initialData.instructors.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-7 text-center text-[16px] text-[#4E607A]">
            Instructor profiles are not currently published.
          </div>
        ) : (
          <div className="space-y-4">
            {initialData.instructors.map((inst) => {
              const avatar = getOptimizedAvatarUrl(inst.user.avatarUrl);
              const initials = inst.user.fullName
                .split(" ")
                .filter(Boolean)
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={inst.id}
                  className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-4"
                >
                  <div className="flex items-center gap-4">
                    {avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatar}
                        alt={inst.user.fullName}
                        className="h-16 w-16 rounded-full object-cover border border-[#102B50]/12 shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 rounded-full bg-[#E6F0FD] text-[#102B50] flex items-center justify-center text-[20px] font-bold shrink-0">
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0">
                      <h2 className="text-[19px] font-bold text-[#102B50]">
                        {inst.user.fullName}
                      </h2>
                      <p className="text-[14px] text-[#4E607A]">
                        {inst.experienceYears} years experience •{" "}
                        {inst.vehicleCategories.map((c) => c.replace(/_/g, " ")).join(", ")}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[14px] font-semibold text-[#102B50]">
                        <Star className="h-4 w-4 text-[#C48A20] fill-current" />
                        <span>{inst.ratingAverage.toFixed(1)}</span>
                        <span className="text-[#4E607A] font-normal">
                          ({inst.reviewCount} reviews)
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[15px] text-[#4E607A] leading-relaxed">{inst.bio}</p>

                  {inst.specialisations.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {inst.specialisations.map((s) => (
                        <span
                          key={s}
                          className="px-3 py-1 rounded-full bg-[#F0F5FC] text-[#102B50] text-[13px] font-semibold"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (profileView === "reviews") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Student Reviews",
          "Verified feedback submitted by enrolled students."
        )}

        {initialData.reviews.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-8 text-center space-y-2">
            <MessageSquareQuote className="h-8 w-8 text-[#1E5BB8] mx-auto" />
            <h2 className="text-[18px] font-bold text-[#102B50]">
              No published reviews yet
            </h2>
            <p className="text-[15px] text-[#4E607A] max-w-md mx-auto">
              Only verified students who have completed an eligible session can submit reviews.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {initialData.reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[16px] font-bold text-[#102B50]">{rev.studentName}</p>
                    <p className="text-[14px] text-[#4E607A]">
                      Instructor: {rev.instructorName}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 text-[#C48A20]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="text-[15px] text-[#102B50] leading-relaxed">{rev.comment}</p>
                {rev.adminResponse && (
                  <div className="rounded-2xl bg-[#F0F5FC] p-3.5 text-[14px] text-[#102B50]">
                    <strong>Office Response:</strong> {rev.adminResponse}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (profileView === "contact") {
    const normalizedPhone = normalizeContactPhone(contact.phone);

    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Contact Us",
          "Reach Veena Driving School for bookings, admissions, and office fee verification."
        )}

        <div className="rounded-3xl bg-white border border-[#102B50]/12 divide-y divide-[#102B50]/8">
          <div className="p-5 flex items-start gap-4">
            <MapPin className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-1" />
            <div>
              <p className="text-[14px] font-semibold text-[#4E607A]">Location &amp; Address</p>
              <p className="text-[16px] font-bold text-[#102B50] mt-0.5">{contact.location}</p>
              <p className="text-[15px] text-[#4E607A] mt-0.5">
                {contact.address ?? "Street address has not been published by the school office yet."}
              </p>
            </div>
          </div>

          <div className="p-5 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-4">
              <Phone className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-1" />
              <div>
                <p className="text-[14px] font-semibold text-[#4E607A]">Office phone</p>
                <p className="text-[16px] font-bold text-[#102B50] mt-0.5">
                  {normalizedPhone?.display ?? "Not configured by the school office yet"}
                </p>
              </div>
            </div>
            {normalizedPhone && (
              <a
                href={normalizedPhone.telHref}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold inline-flex items-center gap-2 no-underline"
              >
                <Phone className="h-4 w-4" />
                <span>Call now</span>
              </a>
            )}
          </div>

          <div className="p-5 flex items-start gap-4">
            <Mail className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-1" />
            <div>
              <p className="text-[14px] font-semibold text-[#4E607A]">Email</p>
              {contact.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="text-[16px] font-bold text-[#1E5BB8] hover:underline mt-0.5 inline-block"
                >
                  {contact.email}
                </a>
              ) : (
                <p className="text-[15px] text-[#4E607A] mt-0.5">
                  Email address has not been published yet.
                </p>
              )}
            </div>
          </div>

          <div className="p-5 flex items-start gap-4">
            <Clock className="h-5 w-5 text-[#1E5BB8] shrink-0 mt-1" />
            <div>
              <p className="text-[14px] font-semibold text-[#4E607A]">Office &amp; training hours</p>
              <p className="text-[15px] text-[#102B50] mt-0.5">
                {contact.hours ??
                  "Office hours have not been published yet. Visit our Changanassery office for course admissions and in-person payments."}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (profileView === "details") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "My Details",
          "Guest session details stored securely on this device."
        )}

        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[15px]">
            <div>
              <p className="text-[13px] font-semibold text-[#4E607A]">Guest name</p>
              <p className="text-[17px] font-bold text-[#102B50] mt-0.5">
                {guestProfile?.name ?? "Not verified yet"}
              </p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-[#4E607A]">Verified mobile</p>
              <p className="text-[17px] font-bold text-[#102B50] mt-0.5">
                {guestProfile?.maskedPhone ?? "None linked"}
              </p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-[#4E607A]">
                Bookings linked to this device
              </p>
              <p className="text-[17px] font-bold text-[#102B50] mt-0.5">
                {sessionBookings.length}
              </p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-[#4E607A]">Account type</p>
              <p className="text-[17px] font-bold text-[#102B50] mt-0.5">
                Guest Mode (No account needed)
              </p>
            </div>
          </div>

          {clearedMsg && (
            <div className="rounded-2xl bg-[#E6F0FD] border border-[#1E5BB8]/25 p-4 text-[15px] text-[#102B50] font-medium">
              Guest booking history on this device has been cleared. Your bookings remain safely
              stored with the school and can still be retrieved using your booking reference and
              mobile number.
            </div>
          )}

          {confirmClear ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-3">
              <p className="text-[15px] font-semibold text-[#9E2E2B]">
                Remove saved guest booking access from this device?
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClearSession()}
                  className="min-h-[46px] px-5 py-2 rounded-xl bg-[#C84B47] text-white text-[15px] font-semibold"
                >
                  {clearing ? "Clearing..." : "Confirm clear"}
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[46px] px-5 py-2 rounded-xl bg-white border border-[#102B50]/15 text-[#102B50] text-[15px] font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            (guestProfile || sessionBookings.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(true);
                  setClearedMsg(false);
                }}
                className="min-h-[48px] px-5 py-2.5 rounded-2xl border border-red-200 bg-red-50/60 text-[#B83B37] text-[15px] font-semibold inline-flex items-center gap-2"
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear guest data from this device</span>
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  if (profileView === "help") {
    const faqs = [
      {
        q: "Do I need a student account to book a practice session?",
        a: "No. Guest Mode lets you reserve an H-Practice or Road Practice session using your name and mobile number. Permanent student accounts are issued only by the Veena Driving School office.",
      },
      {
        q: "How is my payment verified?",
        a: "After you submit your UPI, bank transfer, card reference, or choose Cash at the office, Veena Driving School staff verify the receipt and confirm your session status.",
      },
      {
        q: "How do I check my booking later?",
        a: "Open the Previous Bookings tab and enter both your booking reference code (for example BK-2026-...) and the mobile number used during booking.",
      },
      {
        q: "What does Queue Open mean on H Practice Track?",
        a: "When all active H-track spots for a time slot are booked, you can still reserve a waiting queue position. The office promotes queue entries in order if a spot opens.",
      },
    ];

    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Help & Support",
          "Answers to common questions about guest booking and payments."
        )}

        <div className="space-y-3.5">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="rounded-3xl bg-white border border-[#102B50]/12 p-5 sm:p-6 space-y-2"
            >
              <h2 className="text-[17px] font-bold text-[#102B50]">{item.q}</h2>
              <p className="text-[15px] text-[#4E607A] leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (profileView === "assistance") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Booking Assistance",
          "Guidance for choosing the right practice track for your training."
        )}

        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 flex items-start gap-4">
            <HTrackIcon className="h-12 w-12 text-[#1E5BB8] shrink-0" />
            <div className="space-y-2 flex-1">
              <h2 className="text-[18px] font-bold text-[#102B50]">
                H Practice Track — Four-wheeler
              </h2>
              <p className="text-[15px] text-[#4E607A] leading-relaxed">
                Dedicated H-track reverse alignment and clutch control practice (₹
                {initialData.fees.H_PRACTICE} per session). Available for step-by-step online
                booking.
              </p>
              <button
                type="button"
                onClick={() => startNewBooking("H_PRACTICE")}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold"
              >
                Book H Practice Track
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 flex items-start gap-4">
            <EightTrackIcon className="h-12 w-12 text-[#102B50] shrink-0" />
            <div className="space-y-2 flex-1">
              <h2 className="text-[18px] font-bold text-[#102B50]">
                8 Practice Track — Two-wheeler
              </h2>
              <p className="text-[15px] text-[#4E607A] leading-relaxed">
                Balance and figure-8 track training for gear and gearless two-wheelers. Two-wheeler
                practice schedules are coordinated directly with our Changanassery office.
              </p>
              <button
                type="button"
                onClick={() => openProfileView("contact")}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-[#F0F5FC] border border-[#102B50]/12 text-[#102B50] text-[15px] font-semibold"
              >
                Contact office
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 flex items-start gap-4">
            <RoadTrackIcon className="h-12 w-12 text-[#1E5BB8] shrink-0" />
            <div className="space-y-2 flex-1">
              <h2 className="text-[18px] font-bold text-[#102B50]">
                Road Practice — On-road driving
              </h2>
              <p className="text-[15px] text-[#4E607A] leading-relaxed">
                Guided road driving around Changanassery with a dual-control training car and
                assigned instructor (₹{initialData.fees.ROAD_PRACTICE} per session).
              </p>
              <button
                type="button"
                onClick={() => startNewBooking("ROAD_PRACTICE")}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-[#1E5BB8] text-white text-[15px] font-semibold"
              >
                Book Road Practice
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (profileView === "privacy") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Privacy Policy",
          "How Veena Driving School handles your guest booking information."
        )}
        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-4 text-[15px] text-[#4E607A] leading-[1.7]">
          <p>
            <strong className="text-[#102B50]">Data we collect:</strong> When you reserve a
            practice session in Guest Mode, we collect your name, mobile number, and optional email
            or instructor preference solely to schedule your session and verify payment.
          </p>
          <p>
            <strong className="text-[#102B50]">Booking lookup protection:</strong> Guest bookings
            can only be retrieved by providing both the unique booking reference code and the
            matching mobile number, or via the encrypted HttpOnly session cookie created on your
            device during booking.
          </p>
          <p>
            <strong className="text-[#102B50]">Sensitive data protection:</strong> Personal details
            such as your mobile number and email address are never stored in browser local/session
            storage. You can clear device session access at any time from Profile → My Details.
          </p>
        </div>
      </div>
    );
  }

  if (profileView === "terms") {
    return (
      <div className="space-y-6 veena-guest-fade max-w-3xl mx-auto">
        {renderSubHeader(
          "Terms & Conditions",
          "Booking and practice session guidelines for Veena Driving School."
        )}
        <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 space-y-4 text-[15px] text-[#4E607A] leading-[1.7]">
          <p>
            <strong className="text-[#102B50]">Slot confirmation:</strong> Guest practice
            reservations remain pending until payment verification is completed by the Veena
            Driving School office.
          </p>
          <p>
            <strong className="text-[#102B50]">Arrival &amp; documentation:</strong> Please carry
            valid learner or driving licence documentation as applicable and arrive at least 10
            minutes before your scheduled time slot.
          </p>
          <p>
            <strong className="text-[#102B50]">Schedule changes:</strong> For cancellations or
            rescheduling, please contact the Changanassery office with your booking reference code.
          </p>
        </div>
      </div>
    );
  }

  // Main Profile Menu
  const schoolItems: MenuItemConfig[] = [
    {
      view: "about",
      label: "About Us",
      subtitle: "Changanassery training centre",
      icon: <Info className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "courses",
      label: "Courses",
      subtitle: `${initialData.courses.length} active programs`,
      icon: <BookOpen className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "instructors",
      label: "Instructors",
      subtitle: `${initialData.instructors.length} qualified trainers`,
      icon: <Users className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "reviews",
      label: "Reviews",
      subtitle: "Verified student feedback",
      icon: <MessageSquareQuote className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "contact",
      label: "Contact Us",
      subtitle: contact.location,
      icon: <MapPin className="h-5 w-5 text-[#1E5BB8]" />,
    },
  ];

  const guestServiceItems: MenuItemConfig[] = [
    {
      view: "details",
      label: "My Details",
      subtitle: guestProfile?.name ? `${guestProfile.name} • Active session` : "Device session info",
      icon: <User className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "help",
      label: "Help and Support",
      subtitle: "Common booking questions",
      icon: <HelpCircle className="h-5 w-5 text-[#1E5BB8]" />,
    },
    {
      view: "assistance",
      label: "Booking Assistance",
      subtitle: "Track guide & 2-wheeler info",
      icon: <Compass className="h-5 w-5 text-[#1E5BB8]" />,
    },
  ];

  const additionalItems: MenuItemConfig[] = [
    {
      view: "privacy",
      label: "Privacy Policy",
      icon: <Shield className="h-5 w-5 text-[#4E607A]" />,
    },
    {
      view: "terms",
      label: "Terms and Conditions",
      icon: <FileText className="h-5 w-5 text-[#4E607A]" />,
    },
    {
      href: "/",
      label: "Return to Welcome Screen",
      icon: <LogOut className="h-5 w-5 text-[#4E607A]" />,
    },
  ];

  function renderGroup(title: string, items: MenuItemConfig[]) {
    return (
      <section className="space-y-2.5" aria-label={title}>
        <h2 className="text-[13px] font-bold uppercase tracking-wider text-[#4E607A] px-1">
          {title}
        </h2>
        <div className="rounded-3xl bg-white border border-[#102B50]/12 divide-y divide-[#102B50]/8 overflow-hidden">
          {items.map((item) => {
            const content = (
              <>
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#F0F5FC] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-[#102B50] truncate">
                      {item.label}
                    </p>
                    {item.subtitle && (
                      <p className="text-[13px] text-[#4E607A] truncate">{item.subtitle}</p>
                    )}
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-[#4E607A] shrink-0" />
              </>
            );

            if (item.href) {
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="w-full min-h-[60px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F0F5FC]/70 transition no-underline"
                >
                  {content}
                </Link>
              );
            }

            return (
              <button
                key={item.label}
                type="button"
                onClick={() => item.view && openProfileView(item.view)}
                data-testid={`guest-profile-${item.view}`}
                className="w-full min-h-[60px] px-4 sm:px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-[#F0F5FC]/70 transition"
              >
                {content}
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-7 veena-guest-fade max-w-3xl mx-auto">
      {/* Guest Header Card */}
      <div className="rounded-3xl bg-white border border-[#102B50]/12 p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-14 w-14 rounded-full bg-[#E6F0FD] border border-[#1E5BB8]/25 text-[#102B50] flex items-center justify-center shrink-0">
            <User className="h-7 w-7 text-[#1E5BB8]" />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E6F0FD] text-[#1E5BB8] text-[12px] font-bold">
              Guest Mode
            </span>
            <h1 className="text-[22px] font-bold text-[#102B50] truncate mt-1">
              {guestProfile?.name ?? "Guest Visitor"}
            </h1>
            {guestProfile?.maskedPhone && (
              <p className="text-[14px] text-[#4E607A]">{guestProfile.maskedPhone}</p>
            )}
          </div>
        </div>
      </div>

      {renderGroup("Driving School Information", schoolItems)}
      {renderGroup("Guest Services", guestServiceItems)}
      {renderGroup("Additional Information", additionalItems)}
    </div>
  );
}
