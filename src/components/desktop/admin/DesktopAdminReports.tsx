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

interface OverviewStats {
  totalStudents: number;
  activeStudents: number;
  pendingApprovals: number;
  totalInstructors: number;
  totalCompletedSessions: number;
  waitingHPracticeStudents: number;
  totalRevenue: number;
  outstandingPaymentsAmount: number;
}

const EXPORTS = [
  { label: "Student Registrations CSV", href: "/api/admin/reports/export?type=students" },
  { label: "Session & Queue Report CSV", href: "/api/admin/reports/export?type=sessions" },
  { label: "Attendance Register CSV", href: "/api/admin/reports/export?type=attendance" },
  { label: "Payment Ledger CSV", href: "/api/payments/export" },
  { label: "Vehicle Usage CSV", href: "/api/admin/reports/export?type=vehicles" },
];

export function DesktopAdminReports() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchReportData() {
    const [logsRes, ovRes] = await Promise.all([
      fetch("/api/admin/logs"),
      fetch("/api/admin/overview"),
    ]);
    if (!logsRes.ok) throw new Error("Failed to load audit logs.");
    const logsJson = (await logsRes.json()) as { logs: AuditLogRow[] };
    const ovJson = ovRes.ok ? ((await ovRes.json()) as { stats?: OverviewStats }) : {};
    return { logs: logsJson.logs, stats: ovJson.stats ?? null };
  }

  async function load() {
    setLoading(true);
    try {
      const res = await fetchReportData();
      setLogs(res.logs);
      setStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchReportData()
      .then((res) => {
        if (active) {
          setLogs(res.logs);
          setStats(res.stats);
        }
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
        <h1 className="text-2xl font-light text-[#102B50]">Reports, Analytics &amp; Audit Logs</h1>
        <p className="text-sm text-[#4E607A]">
          Operational analytics, Excel-compatible CSV exports, and account security audit logs.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="veena-card p-4">
            <p className="text-xs text-[#4E607A]">Active / Total Students</p>
            <p className="text-2xl font-light text-[#102B50] mt-1">
              {stats.activeStudents} <span className="text-sm text-[#4E607A]">/ {stats.totalStudents}</span>
            </p>
            <p className="text-[11px] text-[#9B6B16] mt-0.5">{stats.pendingApprovals} pending approval</p>
          </div>
          <div className="veena-card p-4">
            <p className="text-xs text-[#4E607A]">Completed Training Sessions</p>
            <p className="text-2xl font-light text-[#102B50] mt-1">{stats.totalCompletedSessions}</p>
            <p className="text-[11px] text-[#4E607A] mt-0.5">
              {stats.waitingHPracticeStudents} waiting in H-queue
            </p>
          </div>
          <div className="veena-card p-4">
            <p className="text-xs text-[#4E607A]">Total Fee Revenue</p>
            <p className="text-2xl font-light text-[#1E5BB8] mt-1">
              INR {stats.totalRevenue.toLocaleString("en-IN")}
            </p>
            <p className="text-[11px] text-[#4E607A] mt-0.5">{stats.totalInstructors} active instructors</p>
          </div>
          <div className="veena-card p-4">
            <p className="text-xs text-[#4E607A]">Outstanding Balances</p>
            <p className="text-2xl font-light text-[#C48A20] mt-1">
              INR {stats.outstandingPaymentsAmount.toLocaleString("en-IN")}
            </p>
            <p className="text-[11px] text-[#4E607A] mt-0.5">Office fee collection</p>
          </div>
        </div>
      )}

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
