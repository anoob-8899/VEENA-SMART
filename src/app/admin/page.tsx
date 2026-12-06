"use client";

import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
import { DesktopAdminOverview } from "@/components/desktop/admin/DesktopAdminOverview";
import { MobileAdminOverview } from "@/components/mobile/admin/MobileAdminOverview";

export default function AdminOverviewPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Command Center..."
      renderDesktop={() => <DesktopAdminOverview />}
      renderMobile={() => <MobileAdminOverview />}
    />
  );
}
