"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopStudentBookings = dynamic(() => import("@/components/desktop/student/DesktopStudentBookings").then((m) => m.DesktopStudentBookings), { ssr: false });
const MobileStudentBookings = dynamic(() => import("@/components/mobile/student/MobileStudentBookings").then((m) => m.MobileStudentBookings), { ssr: false });

export default function StudentBookingsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading sessions..."
      renderDesktop={() => <DesktopStudentBookings />}
      renderMobile={() => <MobileStudentBookings />}
    />
  );
}
