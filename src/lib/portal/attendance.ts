export type AttendanceStatusValue = "PRESENT" | "LATE" | "ABSENT";

export async function markAttendanceRecord(payload: {
  bookingId?: string;
  studentId: string;
  instructorId?: string;
  date: string;
  status: AttendanceStatusValue;
  acknowledgement?: string;
}) {
  const res = await fetch("/api/attendance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; record?: unknown };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to mark attendance.");
  }
  return json.record;
}

export async function correctAttendanceRecord(payload: {
  id: string;
  status: AttendanceStatusValue;
  correctionNote: string;
  acknowledgement?: string | null;
}) {
  const res = await fetch("/api/attendance", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; record?: unknown };
  if (!res.ok) {
    throw new Error(json.error ?? "Unable to correct attendance.");
  }
  return json.record;
}
