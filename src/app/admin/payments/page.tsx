"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminPayments } from "@/components/desktop/admin/DesktopAdminPayments";
import { MobileAdminPayments } from "@/components/mobile/admin/MobileAdminPayments";

export default function AdminPaymentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Payments..."
      renderDesktop={() => <DesktopAdminPayments />}
      renderMobile={() => <MobileAdminPayments />}
    />
  );
}
