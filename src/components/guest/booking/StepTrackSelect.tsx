"use client";

import { Check, Info } from "lucide-react";
import { useGuestApp } from "../GuestAppContext";
import { EightTrackIcon, HTrackIcon, RoadTrackIcon } from "../GuestTrackIcons";
import type { GuestSessionType } from "@/lib/guest-types";

export function StepTrackSelect() {
  const { initialData, draft, selectTrack, openProfileView } = useGuestApp();

  const hInfo = initialData.practiceTypes.find((p) => p.sessionType === "H_PRACTICE");
  const rInfo = initialData.practiceTypes.find((p) => p.sessionType === "ROAD_PRACTICE");

  const trackOptions: Array<{
    type: GuestSessionType;
    title: string;
    subtitle: string;
    description: string;
    durationMinutes: number;
    fee: number;
    capacity: number;
    icon: typeof HTrackIcon;
  }> = [
    {
      type: "H_PRACTICE",
      title: "H Practice Track",
      subtitle: "Four-wheeler practice",
      description:
        hInfo?.description ??
        "Dedicated H-track reverse alignment and clutch control practice.",
      durationMinutes: hInfo?.defaultDurationMinutes ?? 45,
      fee: initialData.fees.H_PRACTICE,
      capacity: initialData.capacities.H_PRACTICE,
      icon: HTrackIcon,
    },
    {
      type: "ROAD_PRACTICE",
      title: "Road Practice",
      subtitle: "On-road driving practice",
      description:
        rInfo?.description ??
        "On-road town and highway driving practice around Changanassery.",
      durationMinutes: rInfo?.defaultDurationMinutes ?? 60,
      fee: initialData.fees.ROAD_PRACTICE,
      capacity: initialData.capacities.ROAD_PRACTICE,
      icon: RoadTrackIcon,
    },
  ];

  return (
    <div className="space-y-6 veena-guest-fade">
      <div className="space-y-2">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[#102B50]">
          Choose your practice track
        </h1>
        <p className="text-[16px] text-[#4E607A] leading-relaxed">
          Select one track below, then press Continue.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Practice track selection"
        className="space-y-3.5"
      >
        {trackOptions.map((item) => {
          const selected = draft.sessionType === item.type;
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => selectTrack(item.type)}
              data-testid={`guest-track-${item.type}`}
              className={`w-full text-left rounded-3xl p-5 sm:p-6 transition flex items-start gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5BB8] ${
                selected
                  ? "bg-[#E6F0FD]/75 border-2 border-[#1E5BB8] shadow-[0_4px_16px_rgba(30,91,184,0.12)]"
                  : "bg-white border border-[#102B50]/12 hover:border-[#1E5BB8]/45"
              }`}
            >
              <Icon className="h-12 w-12 text-[#1E5BB8] shrink-0 mt-0.5" />

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[19px] font-bold text-[#102B50]">{item.title}</h2>
                    <p className="text-[15px] font-medium text-[#4E607A]">{item.subtitle}</p>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`h-7 w-7 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                      selected
                        ? "bg-[#1E5BB8] border-[#1E5BB8] text-white"
                        : "bg-white border-[#102B50]/25 text-transparent"
                    }`}
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                  </span>
                </div>

                <p className="text-[15px] text-[#4E607A] leading-relaxed">{item.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="px-3 py-1 rounded-full bg-white text-[#102B50] text-[14px] font-bold border border-[#102B50]/10">
                    ₹{item.fee} per session
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#F0F5FC] text-[#4E607A] text-[14px] font-medium">
                    {item.durationMinutes} min
                  </span>
                  {selected && (
                    <span className="px-3 py-1 rounded-full bg-[#1E5BB8] text-white text-[13px] font-semibold">
                      Selected
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Honest Two-Wheeler 8-Track Guidance Card */}
      <div className="rounded-2xl bg-[#F0F5FC] border border-[#102B50]/10 p-5 flex items-start gap-4">
        <EightTrackIcon className="h-11 w-11 text-[#102B50] shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-bold text-[#102B50]">
                8 Practice Track — Two-wheeler
              </h3>
              <p className="text-[14px] text-[#4E607A]">
                Two-wheeler figure-8 sessions are scheduled directly through our Changanassery
                office rather than online slot booking.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openProfileView("contact")}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#1E5BB8] hover:text-[#102B50] transition"
          >
            <Info className="h-4 w-4" />
            <span>Contact office to schedule two-wheeler practice</span>
          </button>
        </div>
      </div>
    </div>
  );
}
