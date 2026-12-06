"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminStudents = dynamic(() => import("@/components/desktop/admin/DesktopAdminStudents").then((m) => m.DesktopAdminStudents), { ssr: false });
const MobileAdminStudents = dynamic(() => import("@/components/mobile/admin/MobileAdminStudents").then((m) => m.MobileAdminStudents), { ssr: false });

export default function AdminStudentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Students..."
      renderDesktop={() => <DesktopAdminStudents />}
      renderMobile={() => <MobileAdminStudents />}
    />
  );
}
