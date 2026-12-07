"use client";

import type { GuestInitialData } from "@/lib/guest-types";
import { GuestAppProvider, useGuestApp } from "./GuestAppContext";
import { GuestShell } from "./GuestShell";
import { GuestHomeScreen } from "./GuestHomeScreen";
import { GuestBookingFlow } from "./booking/GuestBookingFlow";
import { GuestHistoryScreen } from "./GuestHistoryScreen";
import { GuestProfileScreen } from "./GuestProfileScreen";

function GuestScreenRouter() {
  const { tab } = useGuestApp();

  if (tab === "home") return <GuestHomeScreen />;
  if (tab === "book") return <GuestBookingFlow />;
  if (tab === "history") return <GuestHistoryScreen />;
  return <GuestProfileScreen />;
}

export function GuestAppClient({ initialData }: { initialData: GuestInitialData }) {
  return (
    <GuestAppProvider initialData={initialData}>
      <GuestShell>
        <GuestScreenRouter />
      </GuestShell>
    </GuestAppProvider>
  );
}
