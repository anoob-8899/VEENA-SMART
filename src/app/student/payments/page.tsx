"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentPayments = dynamic(() => import("@/components/desktop/student/DesktopStudentPayments").then((m) => m.DesktopStudentPayments), { ssr: false });
const MobileStudentPayments = dynamic(() => import("@/components/mobile/student/MobileStudentPayments").then((m) => m.MobileStudentPayments), { ssr: false });

export default function StudentPaymentsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading payment summary..."
      renderDesktop={() => <DesktopStudentPayments />}
      renderMobile={() => <MobileStudentPayments />}
    />
  );
}
