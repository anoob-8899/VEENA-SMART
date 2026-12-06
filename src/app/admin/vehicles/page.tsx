"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminVehicles = dynamic(() => import("@/components/desktop/admin/DesktopAdminVehicles").then((m) => m.DesktopAdminVehicles), { ssr: false });
const MobileAdminVehicles = dynamic(() => import("@/components/mobile/admin/MobileAdminVehicles").then((m) => m.MobileAdminVehicles), { ssr: false });

export default function AdminVehiclesPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Fleet..."
      renderDesktop={() => <DesktopAdminVehicles />}
      renderMobile={() => <MobileAdminVehicles />}
    />
  );
}
