"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminReports = dynamic(() => import("@/components/desktop/admin/DesktopAdminReports").then((m) => m.DesktopAdminReports), { ssr: false });
const MobileAdminReports = dynamic(() => import("@/components/mobile/admin/MobileAdminReports").then((m) => m.MobileAdminReports), { ssr: false });

export default function AdminReportsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Reports..."
      renderDesktop={() => <DesktopAdminReports />}
      renderMobile={() => <MobileAdminReports />}
    />
  );
}
