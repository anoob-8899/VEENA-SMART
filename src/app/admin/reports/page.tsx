"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  createdAt: string;
  actor: { fullName: string; email: string; role: string };
}

const EXPORTS = [
  { label: "Student Registrations CSV", href: "/api/admin/reports/export?type=students" },
  { label: "Session & Queue Report CSV", href: "/api/admin/reports/export?type=sessions" },
  { label: "Attendance Register CSV", href: "/api/admin/reports/export?type=attendance" },
  { label: "Payment Ledger CSV", href: "/api/payments/export" },
  { label: "Vehicle Usage CSV", href: "/api/admin/reports/export?type=vehicles" },
];

export default function AdminReportsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchLogs() {
    const res = await fetch("/api/admin/logs");
    if (!res.ok) throw new Error("Failed to load audit logs.");
    return ((await res.json()) as { logs: AuditLogRow[] }).logs;
  }

  async function load() {
    setLoading(true);
    try {
      setLogs(await fetchLogs());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchLogs()
      .then((data) => {
        if (active) setLogs(data);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light text-[#102B50]">Reports & Audit Logs</h1>
        <p className="text-sm text-[#4E607A]">
          Download Excel-compatible CSV reports and inspect administrative & account activity logs.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {EXPORTS.map((ex) => (
          <a
            key={ex.href}
            href={ex.href}
            className="veena-card veena-card-hover p-4 flex items-center justify-between gap-2 text-xs font-semibold text-[#102B50]"
          >
            <span>{ex.label}</span>
            <Download className="h-4 w-4 text-[#1E5BB8] shrink-0" />
          </a>
        ))}
      </div>

      {loading ? (
        <LoadingState label="Loading activity logs..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : logs.length === 0 ? (
        <EmptyState title="No Activity Logs" description="System actions will be recorded here." />
      ) : (
        <div className="veena-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#102B50]/[0.06] bg-[#F0F5FC]/80">
            <h2 className="text-sm font-semibold text-[#102B50]">Recent Audit Trail</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#102B50]/[0.06] text-[#4E607A]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#102B50]/[0.06]">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-white/50 transition">
                    <td className="py-3 px-4 text-[#4E607A]">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#102B50]">
                      {l.actor.fullName} ({l.actor.role})
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#1E5BB8]">{l.action}</td>
                    <td className="py-3 px-4 text-[#4E607A]">{l.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
