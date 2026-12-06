"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw } from "lucide-react";

export function PortalErrorView({
  error,
  reset,
  homeHref = "/",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
}) {
  useEffect(() => {
    console.error("[Portal Error Boundary]", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="veena-panel max-w-md w-full p-6 text-center space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-red-50 border border-red-200/80 text-[#C84B47] flex items-center justify-center mx-auto">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#102B50]">Temporary Connection Issue</h2>
          <p className="text-sm text-[#4E607A] leading-relaxed">
            The page could not load right now. Your session is preserved — please retry in a moment.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 px-4 py-2.5 veena-btn-primary text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
          <Link
            href={homeHref}
            className="inline-flex items-center justify-center px-4 py-2.5 veena-btn-secondary text-sm font-semibold"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
