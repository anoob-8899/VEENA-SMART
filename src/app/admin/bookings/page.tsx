"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminBookings } from "@/components/desktop/admin/DesktopAdminBookings";
import { MobileAdminBookings } from "@/components/mobile/admin/MobileAdminBookings";

export default function AdminBookingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Daily Operations..."
      renderDesktop={() => <DesktopAdminBookings />}
      renderMobile={() => <MobileAdminBookings />}
    />
  );
}
