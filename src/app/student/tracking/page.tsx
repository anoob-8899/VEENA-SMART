"use client";

import { useEffect, useState } from "react";
import { VehicleTrackingMap, type TrackedVehicleItem } from "@/components/ui/VehicleTrackingMap";
import { ErrorState, LoadingState } from "@/components/ui/CommonStates";

export default function StudentTrackingPage() {
  const [vehicles, setVehicles] = useState<TrackedVehicleItem[]>([]);
  const [mode, setMode] = useState<"LIVE_PROVIDER" | "DEMO_MODE">("DEMO_MODE");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchTracking() {
    const res = await fetch("/api/tracking");
    if (!res.ok) throw new Error("Failed to load vehicle tracking.");
    return (await res.json()) as {
      trackerConfig: { mode: "LIVE_PROVIDER" | "DEMO_MODE" };
      vehicles: TrackedVehicleItem[];
    };
  }

  async function load() {
    setLoading(true);
    try {
      const data = await fetchTracking();
      setMode(data.trackerConfig.mode);
      setVehicles(data.vehicles);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchTracking()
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
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">Vehicle Location Tracking</h1>
        <p className="text-sm text-[#4E607A]">
          Live or most recently reported position of the vehicle assigned to your upcoming session.
        </p>
      </div>
      <VehicleTrackingMap vehicles={vehicles} trackerMode={mode} onRefresh={load} />
    </div>
  );
}
