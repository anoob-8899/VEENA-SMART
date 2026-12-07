export type GuestTab = "home" | "book" | "history" | "profile";

export type GuestBookingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type GuestProfileView =
  | "menu"
  | "about"
  | "courses"
  | "instructors"
  | "reviews"
  | "contact"
  | "details"
  | "help"
  | "assistance"
  | "privacy"
  | "terms";

export type GuestSessionType = "H_PRACTICE" | "ROAD_PRACTICE";

export interface GuestSchoolContact {
  schoolName: string;
  location: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  hours: string | null;
  aboutSummary: string;
}

export interface GuestPracticeTypeInfo {
  id: string;
  code: string;
  name: string;
  sessionType: GuestSessionType;
  description: string | null;
  defaultDurationMinutes: number;
  maxCapacity: number;
}

export interface GuestPublicCourse {
  id: string;
  code: string;
  name: string;
  vehicleCategory: string;
  description: string;
  durationDays: number;
  hPracticeSessions: number;
  roadPracticeSessions: number;
  feeAmount: number;
}

export interface GuestPublicInstructor {
  id: string;
  instructorCode: string;
  experienceYears: number;
  vehicleCategories: string[];
  specialisations: string[];
  bio: string;
  ratingAverage: number;
  reviewCount: number;
  isAvailable: boolean;
  user: {
    fullName: string;
    avatarUrl?: string | null;
  };
  _count: {
    students: number;
    bookings: number;
  };
}

export interface GuestPublicReview {
  id: string;
  rating: number;
  comment: string;
  adminResponse: string | null;
  createdAt: string;
  studentName: string;
  instructorName: string;
}

export interface GuestPaymentGatewayInfo {
  onlineGatewayConfigured: boolean;
  supportedMethods: string[];
}

export interface GuestInitialData {
  todayKey: string;
  maxBookingDateKey: string;
  holdMinutes: number;
  capacities: {
    H_PRACTICE: number;
    ROAD_PRACTICE: number;
  };
  fees: {
    H_PRACTICE: number;
    ROAD_PRACTICE: number;
  };
  practiceTypes: GuestPracticeTypeInfo[];
  courses: GuestPublicCourse[];
  instructors: GuestPublicInstructor[];
  reviews: GuestPublicReview[];
  schoolContact: GuestSchoolContact;
  paymentGateway: GuestPaymentGatewayInfo;
}

export interface GuestSlotItem {
  startTime: string;
  endTime: string;
  isPast: boolean;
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

export interface GuestMonthDaySummary {
  hOpenSlots: number;
  hQueueSlots: number;
  roadOpenSlots: number;
  totalFutureSlots: number;
}

export interface GuestPracticeSessionItem {
  id: string;
  sessionCode: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  availableSpots: number;
  practiceType: {
    id: string;
    code: string;
    name: string;
    sessionType: GuestSessionType;
    defaultDurationMinutes: number;
  };
  instructor: {
    id: string;
    instructorCode: string;
    user: { fullName: string };
  };
  vehicle?: {
    id?: string;
    registrationNumber: string;
    makeModel: string;
  } | null;
}

export interface GuestSlotsPayload {
  date: string;
  todayKey?: string;
  capacities: { H_PRACTICE: number; ROAD_PRACTICE: number };
  fees: { H_PRACTICE: number; ROAD_PRACTICE: number };
  slots: GuestSlotItem[];
  monthAvailability?: Record<string, GuestMonthDaySummary>;
  practiceSessions: GuestPracticeSessionItem[];
  instructors: Array<{
    id: string;
    instructorCode: string;
    experienceYears: number;
    vehicleCategories: string[];
    user: { fullName: string };
  }>;
  courses: Array<{
    id: string;
    code: string;
    name: string;
    vehicleCategory: string;
    durationDays: number;
    hPracticeSessions: number;
    roadPracticeSessions: number;
    feeAmount: number;
  }>;
  schoolContact?: Partial<GuestSchoolContact>;
  paymentGateway: GuestPaymentGatewayInfo;
}

export interface GuestPaymentReceipt {
  id: string;
  receiptNumber: string;
  amountPaid: number;
  totalCourseFee?: number;
  paymentMethod: string;
  transactionRef: string | null;
  status: string;
  paymentDate: string;
}

export interface GuestBookingRecord {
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
  cancelledReason?: string | null;
  reservationState?: string;
  holdExpiresAt?: string | null;
  notes?: string | null;
  createdAt?: string;
  instructor?: {
    instructorCode?: string;
    user: { fullName: string };
  } | null;
  vehicle?: {
    registrationNumber: string;
    makeModel: string;
  } | null;
  payments?: GuestPaymentReceipt[];
}

export interface GuestBookingDraft {
  sessionType: GuestSessionType | null;
  selectedDate: string | null;
  selectedSlot: { startTime: string; endTime: string } | null;
  selectedPracticeSessionId: string;
  selectedInstructorId: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  notes: string;
  createdBooking: GuestBookingRecord | null;
  bookingFee: number | null;
  paymentReceipt: GuestPaymentReceipt | null;
}

export interface GuestSessionProfile {
  name: string | null;
  maskedPhone: string | null;
}
