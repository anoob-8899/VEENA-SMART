"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminBookings = dynamic(() => import("@/components/desktop/admin/DesktopAdminBookings").then((m) => m.DesktopAdminBookings), { ssr: false });
const MobileAdminBookings = dynamic(() => import("@/components/mobile/admin/MobileAdminBookings").then((m) => m.MobileAdminBookings), { ssr: false });

export default function AdminBookingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Daily Operations..."
      renderDesktop={() => <DesktopAdminBookings />}
      renderMobile={() => <MobileAdminBookings />}
    />
  );
}
