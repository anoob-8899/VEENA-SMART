"use client";

import { PortalErrorView } from "@/components/ui/PortalErrorView";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalErrorView error={error} reset={reset} homeHref="/student" />;
}
