"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminStudentDetail = dynamic(() => import("@/components/desktop/admin/DesktopAdminStudentDetail").then((m) => m.DesktopAdminStudentDetail), { ssr: false });
const MobileAdminStudentDetail = dynamic(() => import("@/components/mobile/admin/MobileAdminStudentDetail").then((m) => m.MobileAdminStudentDetail), { ssr: false });

export default function AdminStudentDetailPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Student Profile..."
      renderDesktop={() => <DesktopAdminStudentDetail />}
      renderMobile={() => <MobileAdminStudentDetail />}
    />
  );
}
