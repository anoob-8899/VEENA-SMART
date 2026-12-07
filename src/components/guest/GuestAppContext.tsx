"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  GuestBookingDraft,
  GuestBookingRecord,
  GuestBookingStep,
  GuestInitialData,
  GuestPaymentReceipt,
  GuestProfileView,
  GuestSessionProfile,
  GuestSessionType,
  GuestTab,
} from "@/lib/guest-types";
import { getIstDateKey, isValidCalendarDateKey } from "@/lib/timezone";

const DRAFT_STORAGE_KEY = "veena_guest_booking_draft_v1";

const VALID_TABS = new Set<GuestTab>(["home", "book", "history", "profile"]);
const VALID_PROFILE_VIEWS = new Set<GuestProfileView>([
  "menu",
  "about",
  "courses",
  "instructors",
  "reviews",
  "contact",
  "details",
  "help",
  "assistance",
  "privacy",
  "terms",
]);

interface NavState {
  tab: GuestTab;
  bookingStep: GuestBookingStep;
  profileView: GuestProfileView;
  selectedHistoryCode: string | null;
}

const DEFAULT_NAV: NavState = {
  tab: "home",
  bookingStep: 1,
  profileView: "menu",
  selectedHistoryCode: null,
};

const EMPTY_DRAFT: GuestBookingDraft = {
  sessionType: null,
  selectedDate: null,
  selectedSlot: null,
  selectedPracticeSessionId: "",
  selectedInstructorId: "",
  guestName: "",
  guestPhone: "",
  guestEmail: "",
  notes: "",
  createdBooking: null,
  bookingFee: null,
  paymentReceipt: null,
};

interface NonPiiStoredDraft {
  sessionType: GuestSessionType | null;
  selectedDate: string | null;
  selectedSlot: { startTime: string; endTime: string } | null;
  bookingStep: GuestBookingStep;
}

function readNonPiiDraft(todayKey: string, maxDateKey: string): NonPiiStoredDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NonPiiStoredDraft>;
    const sessionType =
      parsed.sessionType === "H_PRACTICE" || parsed.sessionType === "ROAD_PRACTICE"
        ? parsed.sessionType
        : null;
    const rawDate = typeof parsed.selectedDate === "string" ? parsed.selectedDate.trim() : "";
    const selectedDate =
      isValidCalendarDateKey(rawDate) && rawDate >= todayKey && rawDate <= maxDateKey
        ? rawDate
        : null;
    const selectedSlot =
      selectedDate &&
      parsed.selectedSlot &&
      typeof parsed.selectedSlot.startTime === "string" &&
      typeof parsed.selectedSlot.endTime === "string"
        ? {
            startTime: parsed.selectedSlot.startTime,
            endTime: parsed.selectedSlot.endTime,
          }
        : null;
    const stepNum = Number(parsed.bookingStep ?? 1);
    const bookingStep: GuestBookingStep =
      stepNum >= 1 && stepNum <= 4 ? (stepNum as GuestBookingStep) : 1;
    return { sessionType, selectedDate, selectedSlot, bookingStep };
  } catch {
    return null;
  }
}

function writeNonPiiDraft(draft: GuestBookingDraft, step: GuestBookingStep) {
  if (typeof window === "undefined") return;
  try {
    if (step >= 6 || draft.createdBooking) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    const clampedStep: GuestBookingStep = step <= 4 ? step : 4;
    const payload: NonPiiStoredDraft = {
      sessionType: draft.sessionType,
      selectedDate: draft.selectedDate,
      selectedSlot: draft.selectedSlot,
      bookingStep: clampedStep,
    };
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function parseNavFromSearch(
  search: string,
  draft: GuestBookingDraft,
  historyState?: unknown
): NavState {
  const params = new URLSearchParams(search);
  const rawTab = params.get("tab") as GuestTab | null;
  const tab: GuestTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "home";

  const rawStep = Number(params.get("step") ?? "1");
  let bookingStep: GuestBookingStep =
    Number.isInteger(rawStep) && rawStep >= 1 && rawStep <= 7
      ? (rawStep as GuestBookingStep)
      : 1;

  // Clamp step safely if prerequisites do not exist (e.g., page refresh or URL tampering)
  if (bookingStep >= 2 && !draft.sessionType) {
    bookingStep = 1;
  } else if (bookingStep >= 3 && !draft.selectedDate) {
    bookingStep = 2;
  } else if (bookingStep >= 4 && !draft.selectedSlot && !draft.selectedPracticeSessionId) {
    bookingStep = 3;
  } else if (bookingStep >= 5 && (!draft.guestName.trim() || !draft.guestPhone.trim())) {
    bookingStep = 4;
  } else if (bookingStep >= 6 && !draft.createdBooking) {
    bookingStep = draft.guestName.trim() && draft.guestPhone.trim() ? 5 : 4;
  } else if (bookingStep === 7 && !draft.paymentReceipt) {
    bookingStep = draft.createdBooking ? 6 : 1;
  }

  const rawView = params.get("view") as GuestProfileView | null;
  const profileView: GuestProfileView =
    rawView && VALID_PROFILE_VIEWS.has(rawView) ? rawView : "menu";

  const stateCode =
    historyState &&
    typeof historyState === "object" &&
    "selectedHistoryCode" in historyState &&
    typeof (historyState as { selectedHistoryCode?: unknown }).selectedHistoryCode === "string"
      ? ((historyState as { selectedHistoryCode: string }).selectedHistoryCode || null)
      : null;

  return {
    tab,
    bookingStep,
    profileView,
    selectedHistoryCode: tab === "history" ? stateCode : null,
  };
}

function buildGuestUrl(nav: NavState): string {
  const params = new URLSearchParams();
  if (nav.tab !== "home") {
    params.set("tab", nav.tab);
  }
  if (nav.tab === "book" && nav.bookingStep > 1) {
    params.set("step", String(nav.bookingStep));
  }
  if (nav.tab === "profile" && nav.profileView !== "menu") {
    params.set("view", nav.profileView);
  }
  const qs = params.toString();
  return qs ? `/guest?${qs}` : "/guest";
}

interface GuestAppContextValue {
  initialData: GuestInitialData;
  tab: GuestTab;
  bookingStep: GuestBookingStep;
  profileView: GuestProfileView;
  selectedHistoryCode: string | null;
  draft: GuestBookingDraft;
  sessionBookings: GuestBookingRecord[];
  loadingSessionBookings: boolean;
  guestProfile: GuestSessionProfile | null;
  setTab: (nextTab: GuestTab) => void;
  goToBookingStep: (step: GuestBookingStep, options?: { replace?: boolean }) => void;
  openProfileView: (view: GuestProfileView) => void;
  openHistoryDetail: (bookingCode: string | null) => void;
  goBack: () => void;
  canGoBack: boolean;
  selectTrack: (track: GuestSessionType) => void;
  selectDate: (dateKey: string) => void;
  selectSlot: (slot: { startTime: string; endTime: string } | null, practiceSessionId?: string) => void;
  updateGuestDetails: (
    patch: Partial<
      Pick<
        GuestBookingDraft,
        "guestName" | "guestPhone" | "guestEmail" | "selectedInstructorId" | "notes"
      >
    >
  ) => void;
  setBookingCreated: (booking: GuestBookingRecord, feeAmount: number) => void;
  updateDraftBookingFee: (feeAmount: number) => void;
  setPaymentCompleted: (receipt: GuestPaymentReceipt) => void;
  startNewBooking: (preselectTrack?: GuestSessionType) => void;
  cancelUnpaidReservation: (bookingCode: string) => Promise<boolean>;
  resumePaymentForBooking: (booking: GuestBookingRecord) => void;
  addVerifiedBooking: (booking: GuestBookingRecord) => void;
  refreshSessionBookings: () => Promise<void>;
  clearGuestSession: () => Promise<void>;
}

const GuestAppContext = createContext<GuestAppContextValue | null>(null);

export function GuestAppProvider({
  initialData,
  children,
}: {
  initialData: GuestInitialData;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState<GuestBookingDraft>(() => {
    const saved = readNonPiiDraft(initialData.todayKey, initialData.maxBookingDateKey);
    if (!saved) return EMPTY_DRAFT;
    return {
      ...EMPTY_DRAFT,
      sessionType: saved.sessionType,
      selectedDate: saved.selectedDate,
      selectedSlot: saved.selectedSlot,
    };
  });

  const [nav, setNav] = useState<NavState>(() => {
    if (typeof window === "undefined") {
      return DEFAULT_NAV;
    }
    const saved = readNonPiiDraft(initialData.todayKey, initialData.maxBookingDateKey);
    const initialDraft: GuestBookingDraft = saved
      ? {
          ...EMPTY_DRAFT,
          sessionType: saved.sessionType,
          selectedDate: saved.selectedDate,
          selectedSlot: saved.selectedSlot,
        }
      : EMPTY_DRAFT;
    return parseNavFromSearch(window.location.search, initialDraft, window.history.state);
  });

  const [sessionBookings, setSessionBookings] = useState<GuestBookingRecord[]>([]);
  const [loadingSessionBookings, setLoadingSessionBookings] = useState(true);
  const [guestProfile, setGuestProfile] = useState<GuestSessionProfile | null>(null);
  const historyDepthRef = useRef(0);
  const draftRef = useRef(draft);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // Sync URL cleanly if initial query parameters were clamped on mount
  useEffect(() => {
    const canonicalUrl = buildGuestUrl(nav);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (canonicalUrl !== currentUrl) {
      window.history.replaceState(nav, "", canonicalUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitNav = useCallback((next: NavState, options?: { replace?: boolean }) => {
    setNav(next);
    writeNonPiiDraft(draftRef.current, next.bookingStep);
    if (typeof window !== "undefined") {
      const targetUrl = buildGuestUrl(next);
      if (options?.replace) {
        window.history.replaceState(next, "", targetUrl);
      } else {
        window.history.pushState(next, "", targetUrl);
        historyDepthRef.current += 1;
      }
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      const nextNav = parseNavFromSearch(window.location.search, draftRef.current, event.state);
      setNav(nextNav);
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const refreshSessionBookings = useCallback(async () => {
    try {
      const res = await fetch("/api/guest/bookings?mode=session", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        bookings?: GuestBookingRecord[];
        guestProfile?: GuestSessionProfile | null;
      };
      setSessionBookings(json.bookings ?? []);
      setGuestProfile(json.guestProfile ?? null);
    } catch {
      // Ignore transient offline error
    } finally {
      setLoadingSessionBookings(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/guest/bookings?mode=session", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          bookings?: GuestBookingRecord[];
          guestProfile?: GuestSessionProfile | null;
        };
      })
      .then((json) => {
        if (!active || !json) return;
        setSessionBookings(json.bookings ?? []);
        setGuestProfile(json.guestProfile ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSessionBookings(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setTab = useCallback(
    (nextTab: GuestTab) => {
      if (nextTab === nav.tab && nav.profileView === "menu" && !nav.selectedHistoryCode) {
        return;
      }
      commitNav({
        tab: nextTab,
        bookingStep: nav.bookingStep,
        profileView: "menu",
        selectedHistoryCode: null,
      });
    },
    [commitNav, nav.bookingStep, nav.profileView, nav.selectedHistoryCode, nav.tab]
  );

  const goToBookingStep = useCallback(
    (step: GuestBookingStep, options?: { replace?: boolean }) => {
      commitNav(
        {
          tab: "book",
          bookingStep: step,
          profileView: "menu",
          selectedHistoryCode: null,
        },
        options
      );
    },
    [commitNav]
  );

  const openProfileView = useCallback(
    (view: GuestProfileView) => {
      commitNav({
        tab: "profile",
        bookingStep: nav.bookingStep,
        profileView: view,
        selectedHistoryCode: null,
      });
    },
    [commitNav, nav.bookingStep]
  );

  const openHistoryDetail = useCallback(
    (bookingCode: string | null) => {
      commitNav({
        tab: "history",
        bookingStep: nav.bookingStep,
        profileView: "menu",
        selectedHistoryCode: bookingCode,
      });
    },
    [commitNav, nav.bookingStep]
  );

  const goBack = useCallback(() => {
    if (historyDepthRef.current > 0 && typeof window !== "undefined") {
      window.history.back();
      return;
    }

    if (nav.tab === "book") {
      if (nav.bookingStep === 7) {
        commitNav({ ...nav, tab: "home", bookingStep: 1 }, { replace: true });
      } else if (nav.bookingStep > 1) {
        commitNav(
          { ...nav, bookingStep: (nav.bookingStep - 1) as GuestBookingStep },
          { replace: true }
        );
      } else {
        commitNav({ ...nav, tab: "home" }, { replace: true });
      }
      return;
    }

    if (nav.tab === "profile" && nav.profileView !== "menu") {
      commitNav({ ...nav, profileView: "menu" }, { replace: true });
      return;
    }

    if (nav.tab === "history" && nav.selectedHistoryCode) {
      commitNav({ ...nav, selectedHistoryCode: null }, { replace: true });
      return;
    }

    commitNav(
      { tab: "home", bookingStep: nav.bookingStep, profileView: "menu", selectedHistoryCode: null },
      { replace: true }
    );
  }, [commitNav, nav]);

  const addVerifiedBooking = useCallback((booking: GuestBookingRecord) => {
    setSessionBookings((prev) => {
      const idx = prev.findIndex((b) => b.bookingCode === booking.bookingCode);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = booking;
        return copy;
      }
      return [booking, ...prev];
    });
  }, []);

  const cancelUnpaidReservation = useCallback(
    async (bookingCode: string): Promise<boolean> => {
      try {
        const res = await fetch("/api/guest/bookings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "CANCEL_UNPAID", bookingCode }),
        });
        if (!res.ok) return false;
        const json = (await res.json()) as { booking?: GuestBookingRecord };
        if (json.booking) {
          addVerifiedBooking(json.booking);
        }
        setDraft((prev) =>
          prev.createdBooking?.bookingCode === bookingCode
            ? { ...prev, createdBooking: null, bookingFee: null, paymentReceipt: null }
            : prev
        );
        return true;
      } catch {
        return false;
      }
    },
    [addVerifiedBooking]
  );

  const releaseUnpaidBookingIfAny = useCallback(
    (booking: GuestBookingRecord | null) => {
      if (!booking) return;
      const hasSubmittedPayment = (booking.payments ?? []).some(
        (p) => p.status === "PAID" || p.status === "PENDING"
      );
      if (
        !hasSubmittedPayment &&
        booking.status !== "CANCELLED" &&
        booking.status !== "COMPLETED" &&
        booking.reservationState !== "EXPIRED"
      ) {
        void cancelUnpaidReservation(booking.bookingCode);
      }
    },
    [cancelUnpaidReservation]
  );

  const selectTrack = useCallback(
    (track: GuestSessionType) => {
      const current = draftRef.current;
      if (current.createdBooking && current.sessionType !== track) {
        releaseUnpaidBookingIfAny(current.createdBooking);
      }
      setDraft((prev) => {
        if (prev.sessionType === track && !prev.createdBooking) {
          return prev;
        }
        const next: GuestBookingDraft = {
          ...prev,
          sessionType: track,
          selectedSlot: null,
          selectedPracticeSessionId: "",
          createdBooking: null,
          bookingFee: null,
          paymentReceipt: null,
        };
        writeNonPiiDraft(next, nav.bookingStep);
        return next;
      });
    },
    [nav.bookingStep, releaseUnpaidBookingIfAny]
  );

  const selectDate = useCallback(
    (dateKey: string) => {
      const current = draftRef.current;
      if (current.createdBooking && current.selectedDate !== dateKey) {
        releaseUnpaidBookingIfAny(current.createdBooking);
      }
      setDraft((prev) => {
        if (prev.selectedDate === dateKey && !prev.createdBooking) {
          return prev;
        }
        const next: GuestBookingDraft = {
          ...prev,
          selectedDate: dateKey,
          selectedSlot: null,
          selectedPracticeSessionId: "",
          createdBooking: null,
          bookingFee: null,
          paymentReceipt: null,
        };
        writeNonPiiDraft(next, nav.bookingStep);
        return next;
      });
    },
    [nav.bookingStep, releaseUnpaidBookingIfAny]
  );

  const selectSlot = useCallback(
    (slot: { startTime: string; endTime: string } | null, practiceSessionId = "") => {
      const current = draftRef.current;
      const changed =
        current.selectedSlot?.startTime !== slot?.startTime ||
        current.selectedSlot?.endTime !== slot?.endTime ||
        current.selectedPracticeSessionId !== practiceSessionId;
      if (current.createdBooking && changed) {
        releaseUnpaidBookingIfAny(current.createdBooking);
      }
      setDraft((prev) => {
        const next: GuestBookingDraft = {
          ...prev,
          selectedSlot: slot,
          selectedPracticeSessionId: practiceSessionId,
          createdBooking: null,
          bookingFee: null,
          paymentReceipt: null,
        };
        writeNonPiiDraft(next, nav.bookingStep);
        return next;
      });
    },
    [nav.bookingStep, releaseUnpaidBookingIfAny]
  );

  const updateGuestDetails = useCallback(
    (
      patch: Partial<
        Pick<
          GuestBookingDraft,
          "guestName" | "guestPhone" | "guestEmail" | "selectedInstructorId" | "notes"
        >
      >
    ) => {
      setDraft((prev) => ({
        ...prev,
        ...patch,
      }));
    },
    []
  );

  const setBookingCreated = useCallback(
    (booking: GuestBookingRecord, feeAmount: number) => {
      setDraft((prev) => {
        const next: GuestBookingDraft = {
          ...prev,
          createdBooking: booking,
          bookingFee: feeAmount,
          paymentReceipt: null,
        };
        writeNonPiiDraft(next, 6);
        return next;
      });
      addVerifiedBooking(booking);
      if (booking.guestName) {
        setGuestProfile((prev) => ({
          name: booking.guestName,
          maskedPhone: booking.guestPhone ?? prev?.maskedPhone ?? null,
        }));
      }
    },
    [addVerifiedBooking]
  );

  const updateDraftBookingFee = useCallback((feeAmount: number) => {
    setDraft((prev) => ({
      ...prev,
      bookingFee: feeAmount,
    }));
  }, []);

  const setPaymentCompleted = useCallback(
    (receipt: GuestPaymentReceipt) => {
      setDraft((prev) => {
        const updatedBooking = prev.createdBooking
          ? {
              ...prev.createdBooking,
              reservationState: "PAYMENT_PENDING_VERIFICATION",
              holdExpiresAt: null,
              payments: [receipt, ...(prev.createdBooking.payments ?? [])],
            }
          : null;
        if (updatedBooking) {
          addVerifiedBooking(updatedBooking);
        }
        return {
          ...prev,
          createdBooking: updatedBooking,
          paymentReceipt: receipt,
        };
      });
      void refreshSessionBookings();
    },
    [addVerifiedBooking, refreshSessionBookings]
  );

  const startNewBooking = useCallback(
    (preselectTrack?: GuestSessionType) => {
      releaseUnpaidBookingIfAny(draftRef.current.createdBooking);

      const next: GuestBookingDraft = {
        ...EMPTY_DRAFT,
        sessionType: preselectTrack ?? null,
      };
      setDraft(next);
      draftRef.current = next;
      commitNav({
        tab: "book",
        bookingStep: 1,
        profileView: "menu",
        selectedHistoryCode: null,
      });
    },
    [commitNav, releaseUnpaidBookingIfAny]
  );

  const resumePaymentForBooking = useCallback(
    (booking: GuestBookingRecord) => {
      const authoritativeFee =
        booking.sessionType === "H_PRACTICE"
          ? initialData.fees.H_PRACTICE
          : initialData.fees.ROAD_PRACTICE;

      const next: GuestBookingDraft = {
        ...EMPTY_DRAFT,
        sessionType:
          booking.sessionType === "ROAD_PRACTICE" ? "ROAD_PRACTICE" : "H_PRACTICE",
        selectedDate: getIstDateKey(booking.scheduledDate),
        selectedSlot: { startTime: booking.startTime, endTime: booking.endTime },
        guestName: booking.guestName ?? "",
        guestPhone: "",
        guestEmail: booking.guestEmail ?? "",
        createdBooking: booking,
        bookingFee: authoritativeFee,
        paymentReceipt: null,
      };
      setDraft(next);
      draftRef.current = next;
      commitNav({
        tab: "book",
        bookingStep: 6,
        profileView: "menu",
        selectedHistoryCode: null,
      });
    },
    [commitNav, initialData.fees.H_PRACTICE, initialData.fees.ROAD_PRACTICE]
  );

  const clearGuestSession = useCallback(async () => {
    await fetch("/api/guest/bookings", { method: "DELETE" }).catch(() => {});
    setSessionBookings([]);
    setGuestProfile(null);
    setDraft(EMPTY_DRAFT);
    draftRef.current = EMPTY_DRAFT;
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  const canGoBack =
    (nav.tab === "book" && nav.bookingStep > 1) ||
    (nav.tab === "profile" && nav.profileView !== "menu") ||
    (nav.tab === "history" && Boolean(nav.selectedHistoryCode));

  return (
    <GuestAppContext.Provider
      value={{
        initialData,
        tab: nav.tab,
        bookingStep: nav.bookingStep,
        profileView: nav.profileView,
        selectedHistoryCode: nav.selectedHistoryCode,
        draft,
        sessionBookings,
        loadingSessionBookings,
        guestProfile,
        setTab,
        goToBookingStep,
        openProfileView,
        openHistoryDetail,
        goBack,
        canGoBack,
        selectTrack,
        selectDate,
        selectSlot,
        updateGuestDetails,
        setBookingCreated,
        updateDraftBookingFee,
        setPaymentCompleted,
        startNewBooking,
        cancelUnpaidReservation,
        resumePaymentForBooking,
        addVerifiedBooking,
        refreshSessionBookings,
        clearGuestSession,
      }}
    >
      {children}
    </GuestAppContext.Provider>
  );
}

export function useGuestApp(): GuestAppContextValue {
  const ctx = useContext(GuestAppContext);
  if (!ctx) {
    throw new Error("useGuestApp must be used inside GuestAppProvider.");
  }
  return ctx;
}
