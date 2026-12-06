"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Shield } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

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

export function MobileAdminReports() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReportData = useCallback(async () => {
    const [logsRes, ovRes] = await Promise.all([
      fetch("/api/admin/logs"),
      fetch("/api/admin/overview"),
    ]);
    if (!logsRes.ok) throw new Error("Failed to load audit logs.");
    const logsJson = (await logsRes.json()) as { logs: AuditLogRow[] };
    const ovJson = ovRes.ok ? ((await ovRes.json()) as { stats?: OverviewStats }) : {};
    return { logs: logsJson.logs, stats: ovJson.stats ?? null };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchReportData();
      setLogs(res.logs);
      setStats(res.stats);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading reports");
    } finally {
      setLoading(false);
    }
  }, [fetchReportData]);

  useEffect(() => {
    let active = true;
    fetchReportData()
      .then((res) => {
        if (!active) return;
        setLogs(res.logs);
        setStats(res.stats);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Error loading reports");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchReportData]);

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="Reports & Audit Logs"
        subtitle="Operational metrics, CSV downloads, and account activity."
      />

      {stats && (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="veena-card p-3.5">
            <p className="text-[11px] text-[#7C8CA3]">Active / Total Students</p>
            <p className="text-lg font-semibold text-[#102B50] mt-0.5">
              {stats.activeStudents} <span className="text-xs font-normal text-[#4E607A]">/ {stats.totalStudents}</span>
            </p>
          </div>
          <div className="veena-card p-3.5">
            <p className="text-[11px] text-[#7C8CA3]">Completed Sessions</p>
            <p className="text-lg font-semibold text-[#102B50] mt-0.5">
              {stats.totalCompletedSessions}
            </p>
          </div>
          <div className="veena-card p-3.5">
            <p className="text-[11px] text-[#7C8CA3]">Total Revenue</p>
            <p className="text-lg font-semibold text-[#16A34A] mt-0.5">
              ₹{stats.totalRevenue.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="veena-card p-3.5">
            <p className="text-[11px] text-[#7C8CA3]">Pending Dues</p>
            <p className="text-lg font-semibold text-[#D97706] mt-0.5">
              ₹{stats.outstandingPaymentsAmount.toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      )}

      <div className="veena-card p-4 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
          Excel CSV Exports
        </h2>
        <div className="space-y-2">
          {EXPORTS.map((exp) => (
            <a
              key={exp.href}
              href={exp.href}
              className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/85 border border-white/90 text-xs font-semibold text-[#102B50] min-h-[42px]"
            >
              <span>{exp.label}</span>
              <Download className="h-4 w-4 text-[#1E5BB8] shrink-0" />
            </a>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7C8CA3]">
          Recent Audit Trail
        </h2>
        {loading ? (
          <LoadingState label="Loading audit logs..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : logs.length === 0 ? (
          <EmptyState title="No Logs Yet" description="Security and operational actions appear here." />
        ) : (
          <div className="space-y-2.5">
            {logs.slice(0, 40).map((log) => (
              <div key={log.id} className="veena-card p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#1E5BB8]">
                    <Shield className="h-3 w-3" />
                    {log.action}
                  </span>
                  <span className="text-[10px] text-[#7C8CA3]">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#102B50]">
                  {log.actor.fullName} ({log.actor.role}) • {log.entityType}
                </p>
                {log.details && (
                  <p className="text-[11px] text-[#4E607A] break-words">{log.details}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
