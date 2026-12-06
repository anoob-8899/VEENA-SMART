"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminOverview = dynamic(() => import("@/components/desktop/admin/DesktopAdminOverview").then((m) => m.DesktopAdminOverview), { ssr: false });
const MobileAdminOverview = dynamic(() => import("@/components/mobile/admin/MobileAdminOverview").then((m) => m.MobileAdminOverview), { ssr: false });

export default function AdminOverviewPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Command Center..."
      renderDesktop={() => <DesktopAdminOverview />}
      renderMobile={() => <MobileAdminOverview />}
    />
  );
}
