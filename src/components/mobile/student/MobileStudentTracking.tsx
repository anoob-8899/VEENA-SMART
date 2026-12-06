"use client";

import { useCallback, useEffect, useState } from "react";
import { VehicleTrackingMap, type TrackedVehicleItem } from "@/components/ui/VehicleTrackingMap";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

export function MobileStudentTracking() {
  const [vehicles, setVehicles] = useState<TrackedVehicleItem[]>([]);
  const [mode, setMode] = useState<"LIVE_PROVIDER" | "DEMO_MODE">("DEMO_MODE");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/tracking");
      if (!res.ok) throw new Error("Failed to load vehicle tracking.");
      const data = (await res.json()) as {
        trackerConfig: { mode: "LIVE_PROVIDER" | "DEMO_MODE" };
        vehicles: TrackedVehicleItem[];
      };
      setMode(data.trackerConfig.mode);
      setVehicles(data.vehicles);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/tracking")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load vehicle tracking.");
        return (await res.json()) as {
          trackerConfig: { mode: "LIVE_PROVIDER" | "DEMO_MODE" };
          vehicles: TrackedVehicleItem[];
        };
      })
      .then((data) => {
        if (!active) return;
        setMode(data.trackerConfig.mode);
        setVehicles(data.vehicles);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Checking assigned vehicle GPS..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4" data-testid="mobile-student-tracking">
      <MobilePageHeader
        title="Vehicle Tracking"
        subtitle="Last reported GPS position of your assigned training vehicle."
      />
      <VehicleTrackingMap vehicles={vehicles} trackerMode={mode} onRefresh={load} />
    </div>
  );
}
