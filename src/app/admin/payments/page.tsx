"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminPayments = dynamic(() => import("@/components/desktop/admin/DesktopAdminPayments").then((m) => m.DesktopAdminPayments), { ssr: false });
const MobileAdminPayments = dynamic(() => import("@/components/mobile/admin/MobileAdminPayments").then((m) => m.MobileAdminPayments), { ssr: false });

export default function AdminPaymentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Payments..."
      renderDesktop={() => <DesktopAdminPayments />}
      renderMobile={() => <MobileAdminPayments />}
    />
  );
}
