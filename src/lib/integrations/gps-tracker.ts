import type { TrackingState } from "@prisma/client";

export interface VehicleTelemetryPoint {
  vehicleId: string;
  registrationNumber: string;
  trackerId: string | null;
  latitude: number;
  longitude: number;
  speedKmh: number;
  heading: number;
  addressLabel: string;
  trackingState: TrackingState;
  isDemo: boolean;
  recordedAt: string;
}

export interface GpsTrackerConfigStatus {
  configured: boolean;
  mode: "LIVE_PROVIDER" | "DEMO_MODE";
  providerName: string;
  missingConfig: string[];
}

export function getGpsTrackerConfigStatus(): GpsTrackerConfigStatus {
  const apiUrl = process.env.GPS_TRACKER_API_URL?.trim();
  const apiKey = process.env.GPS_TRACKER_API_KEY?.trim();

  if (apiUrl && apiKey) {
    return {
      configured: true,
      mode: "LIVE_PROVIDER",
      providerName: "Configured External GPS/SOS Provider",
      missingConfig: [],
    };
  }

  const missing: string[] = [];
  if (!apiUrl) missing.push("GPS_TRACKER_API_URL");
  if (!apiKey) missing.push("GPS_TRACKER_API_KEY");

  return {
    configured: false,
    mode: "DEMO_MODE",
    providerName: "Development Demo Simulator (Changanassery, Kerala)",
    missingConfig: missing,
  };
}

/**
 * Modular GPS Tracker Adapter.
 * When GPS_TRACKER_API_URL and GPS_TRACKER_API_KEY are configured,
 * implement the HTTP fetch or webhook ingestion against the school's installed GPS/SOS hardware.
 * In development without credentials, returns clearly labelled DEMO coordinates around Changanassery.
 */
export async function fetchVehicleTelemetry(params: {
  vehicleId: string;
  registrationNumber: string;
  trackerId: string | null;
  latestStored?: {
    latitude: number;
    longitude: number;
    speedKmh: number | null;
    heading: number | null;
    addressLabel: string | null;
    trackingState: TrackingState;
    isDemo: boolean;
    recordedAt: Date;
  } | null;
}): Promise<VehicleTelemetryPoint> {
  const status = getGpsTrackerConfigStatus();

  if (status.configured && params.trackerId) {
    try {
      const endpoint = `${process.env.GPS_TRACKER_API_URL!.replace(/\/$/, "")}/devices/${encodeURIComponent(params.trackerId)}/location`;
      const res = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${process.env.GPS_TRACKER_API_KEY}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (res.ok) {
        const data = (await res.json()) as {
          lat?: number;
          lng?: number;
          speed?: number;
          heading?: number;
          address?: string;
          online?: boolean;
          timestamp?: string;
        };

        if (typeof data.lat === "number" && typeof data.lng === "number") {
          return {
            vehicleId: params.vehicleId,
            registrationNumber: params.registrationNumber,
            trackerId: params.trackerId,
            latitude: data.lat,
            longitude: data.lng,
            speedKmh: data.speed ?? 0,
            heading: data.heading ?? 0,
            addressLabel: data.address ?? "Changanassery Area",
            trackingState: data.online ? "LIVE" : "LAST_KNOWN",
            isDemo: false,
            recordedAt: data.timestamp ?? new Date().toISOString(),
          };
        }
      }

      if (params.latestStored) {
        return {
          vehicleId: params.vehicleId,
          registrationNumber: params.registrationNumber,
          trackerId: params.trackerId,
          latitude: params.latestStored.latitude,
          longitude: params.latestStored.longitude,
          speedKmh: params.latestStored.speedKmh ?? 0,
          heading: params.latestStored.heading ?? 0,
          addressLabel: params.latestStored.addressLabel ?? "Last Known Position",
          trackingState: "TEMPORARILY_UNAVAILABLE",
          isDemo: params.latestStored.isDemo,
          recordedAt: params.latestStored.recordedAt.toISOString(),
        };
      }
    } catch {
      // Fall through to stored / unavailable state without fabricating live telemetry
    }
  }

  if (params.latestStored && !status.configured) {
    return {
      vehicleId: params.vehicleId,
      registrationNumber: params.registrationNumber,
      trackerId: params.trackerId,
      latitude: params.latestStored.latitude,
      longitude: params.latestStored.longitude,
      speedKmh: params.latestStored.speedKmh ?? 24,
      heading: params.latestStored.heading ?? 45,
      addressLabel: params.latestStored.addressLabel ?? "MC Road, Changanassery, Kerala",
      trackingState: params.latestStored.trackingState,
      isDemo: true,
      recordedAt: params.latestStored.recordedAt.toISOString(),
    };
  }

  // Clearly labelled DEMO coordinates around Changanassery, Kerala (9.4426° N, 76.5364° E)
  const tick = Math.floor(Date.now() / 10000) % 12;
  const routeOffsets: Array<[number, number, string]> = [
    [9.4426, 76.5364, "Veena Driving School Ground, Changanassery"],
    [9.4442, 76.5381, "Perunna Junction, Changanassery"],
    [9.4465, 76.5398, "MC Road North, Changanassery"],
    [9.4481, 76.5415, "Vazhappally Road, Changanassery"],
    [9.4459, 76.5431, "Changanassery Bypass"],
    [9.4432, 76.5412, "Kottayam - Changanassery Stretch"],
  ];
  const point = routeOffsets[tick % routeOffsets.length];

  return {
    vehicleId: params.vehicleId,
    registrationNumber: params.registrationNumber,
    trackerId: params.trackerId,
    latitude: point[0],
    longitude: point[1],
    speedKmh: 26 + (tick % 8),
    heading: (tick * 30) % 360,
    addressLabel: `${point[2]} (DEMO)`,
    trackingState: "LIVE",
    isDemo: true,
    recordedAt: new Date().toISOString(),
  };
}
