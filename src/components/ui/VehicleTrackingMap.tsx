"use client";

import { useState } from "react";
import { Car, Clock, MapPin, Minus, Navigation, Plus, Radio, RefreshCw } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export interface TrackedVehicleItem {
  id: string;
  registrationNumber: string;
  makeModel: string;
  vehicleStatus: string;
  sessionStatus?: string;
  dailyStatus?: string;
  sessionCode?: string;
  sessionTime?: string;
  instructorName: string;
  trackerDeviceId?: string | null;
  trackerStatus?: string;
  trackingAvailable?: boolean;
  telemetry: {
    latitude: number;
    longitude: number;
    speedKmh: number;
    heading: number;
    addressLabel: string;
    trackingState: string;
    isDemo: boolean;
    recordedAt: string;
  };
}

export function VehicleTrackingMap({
  vehicles,
  trackerMode,
  onRefresh,
}: {
  vehicles: TrackedVehicleItem[];
  trackerMode: "LIVE_PROVIDER" | "DEMO_MODE";
  onRefresh?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(vehicles[0]?.id ?? "");
  const [zoom, setZoom] = useState<number>(15);

  const selected = vehicles.find((v) => v.id === selectedId) ?? vehicles[0];

  if (!selected) {
    return (
      <div className="veena-card p-8 text-center">
        <Car className="h-10 w-10 text-[#1E5BB8] mx-auto mb-3" />
        <h3 className="text-base font-semibold text-[#102B50]">No Assigned Vehicle Yet</h3>
        <p className="text-sm text-[#4E607A] mt-1">
          Once a vehicle is assigned to your upcoming training session, its location will appear here.
        </p>
      </div>
    );
  }

  const delta = 0.012 / Math.pow(1.3, zoom - 14);
  const lat = selected.telemetry.latitude;
  const lng = selected.telemetry.longitude;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;

  return (
    <div className="space-y-4">
      {/* Top Status & Mode Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/75 backdrop-blur-md border border-white/80 text-xs font-semibold text-[#102B50] shadow-xs">
            <Radio className="h-3.5 w-3.5 text-[#1E5BB8]" />
            {trackerMode === "DEMO_MODE" || selected.telemetry.isDemo
              ? "DEMO Tracking Mode (Simulated Changanassery Route)"
              : "Connected GPS/SOS Tracker"}
          </span>
          {selected.sessionStatus && <StatusBadge status={selected.sessionStatus} />}
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full veena-btn-secondary text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#1E5BB8]" />
            Refresh Position
          </button>
        )}
      </div>

      {/* Horizontal Vehicle Selector Chips */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {vehicles.map((v) => {
          const active = v.id === selected.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedId(v.id)}
              className={`shrink-0 flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all duration-200 ${
                active
                  ? "bg-[#E6F0FD]/85 backdrop-blur-md text-[#102B50] border-[#1E5BB8]/30 shadow-sm"
                  : "bg-white/65 backdrop-blur-md text-[#102B50] border-white/80 hover:bg-white/85"
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                  active ? "bg-[#1E5BB8] text-white" : "bg-[#F0F5FC] text-[#4E607A]"
                }`}
              >
                <Car className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold">{v.registrationNumber}</p>
                <p className={`text-[11px] ${active ? "text-[#102B50]/80" : "text-[#4E607A]"}`}>
                  {v.instructorName}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Map Session Card */}
      <div className="veena-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#102B50]">Map Session</h3>
            <p className="text-xs text-[#4E607A]">
              {selected.telemetry.latitude.toFixed(4)}° N, {selected.telemetry.longitude.toFixed(4)}° E
            </p>
          </div>
          <StatusBadge status={selected.telemetry.trackingState} />
        </div>

        <div className="relative rounded-2xl overflow-hidden border border-white/80 bg-[#EDF2FA] h-80 sm:h-96">
          <iframe
            title={`Location map for ${selected.registrationNumber}`}
            src={osmEmbedUrl}
            className="w-full h-full border-0"
            loading="lazy"
          />

          {/* Zoom Controls (+ / -) */}
          <div className="absolute top-3 right-3 flex flex-col bg-white/85 backdrop-blur-xl rounded-2xl border border-white/90 shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(18, z + 1))}
              className="p-2.5 hover:bg-[#E6F0FD]/70 text-[#102B50] border-b border-[#102B50]/[0.06] transition"
              aria-label="Zoom in"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(11, z - 1))}
              className="p-2.5 hover:bg-[#E6F0FD]/70 text-[#102B50] transition"
              aria-label="Zoom out"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Floating-Style Vehicle Detail Card */}
        <div className="rounded-2xl border border-white/85 bg-[#F0F5FC]/80 backdrop-blur-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E6F0FD] text-[#1E5BB8] border border-[#1E5BB8]/15 flex items-center justify-center shrink-0">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-[#102B50]">{selected.registrationNumber}</h4>
                <span className="text-xs text-[#4E607A]">• {selected.makeModel}</span>
                <StatusBadge status={selected.vehicleStatus} />
              </div>
              <p className="text-xs text-[#102B50] mt-1 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#1E5BB8]" />
                {selected.telemetry.addressLabel}
              </p>
              <p className="text-xs text-[#4E607A] mt-0.5">
                Instructor: <span className="font-semibold text-[#102B50]">{selected.instructorName}</span>
                {selected.sessionTime ? ` • Session: ${selected.sessionTime}` : ""}
              </p>
              <p className="text-[11px] text-[#4E607A] mt-0.5">
                Tracking Availability:{" "}
                <span className="font-semibold text-[#102B50]">
                  {selected.trackingAvailable === false
                    ? "Unavailable (No GPS/SOS unit linked)"
                    : trackerMode === "DEMO_MODE" || selected.telemetry.isDemo
                      ? `DEMO Mode (${selected.trackerDeviceId ?? "Simulator"})`
                      : `Live GPS/SOS (${selected.trackerDeviceId ?? "Active"})`}
                </span>
              </p>
            </div>
          </div>

          <div className="flex sm:flex-col items-end justify-between gap-1 text-right">
            <span className="text-xs font-semibold text-[#1E5BB8]">
              {selected.telemetry.speedKmh} km/h
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#4E607A]">
              <Clock className="h-3 w-3" />
              Updated {new Date(selected.telemetry.recordedAt).toLocaleTimeString()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
