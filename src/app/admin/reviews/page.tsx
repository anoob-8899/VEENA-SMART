"use client";

import dynamic from "next/dynamic";
import { ResponsiveExperience } from "@/components/layout/ResponsiveExperience";
const DesktopAdminReviews = dynamic(() => import("@/components/desktop/admin/DesktopAdminReviews").then((m) => m.DesktopAdminReviews), { ssr: false });
const MobileAdminReviews = dynamic(() => import("@/components/mobile/admin/MobileAdminReviews").then((m) => m.MobileAdminReviews), { ssr: false });

export default function AdminReviewsPage() {
  return (
    <ResponsiveExperience
      loadingLabel="Loading Reviews..."
      renderDesktop={() => <DesktopAdminReviews />}
      renderMobile={() => <MobileAdminReviews />}
    />
  );
}
