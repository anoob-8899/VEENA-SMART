"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminReports } from "@/components/desktop/admin/DesktopAdminReports";
import { MobileAdminReports } from "@/components/mobile/admin/MobileAdminReports";

export default function AdminReportsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Reports..."
      renderDesktop={() => <DesktopAdminReports />}
      renderMobile={() => <MobileAdminReports />}
    />
  );
}
