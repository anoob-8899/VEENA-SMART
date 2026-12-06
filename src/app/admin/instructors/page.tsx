"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminInstructors = dynamic(() => import("@/components/desktop/admin/DesktopAdminInstructors").then((m) => m.DesktopAdminInstructors), { ssr: false });
const MobileAdminInstructors = dynamic(() => import("@/components/mobile/admin/MobileAdminInstructors").then((m) => m.MobileAdminInstructors), { ssr: false });

export default function AdminInstructorsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Instructors..."
      renderDesktop={() => <DesktopAdminInstructors />}
      renderMobile={() => <MobileAdminInstructors />}
    />
  );
}
