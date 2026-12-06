"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck } from "lucide-react";
import { EmptyState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader, MobilePillTabs } from "@/components/mobile/MobilePrimitives";
import type { NotificationItem } from "@/lib/portal/types";

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "UNREAD", label: "Unread" },
  { key: "BOOKING", label: "Bookings" },
  { key: "ASSIGNMENT", label: "Assignments" },
  { key: "PAYMENT", label: "Payments" },
  { key: "APPROVAL", label: "Approvals" },
];

export function MobileStudentNotifications() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/notifications");
    if (res.ok) {
      setItems(((await res.json()) as { notifications: NotificationItem[] }).notifications);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { notifications: NotificationItem[] } | null) => {
        if (!cancelled && json) setItems(json.notifications);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await load();
  }

  async function markOneRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }

  if (loading) return <LoadingState label="Loading notifications..." />;

  const unreadCount = items.filter((i) => !i.isRead).length;
  const filtered = items.filter((n) => {
    if (filter === "ALL") return true;
    if (filter === "UNREAD") return !n.isRead;
    return n.type === filter;
  });

  return (
    <div className="space-y-4" data-testid="mobile-student-notifications">
      <MobilePageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
        action={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold"
            >
              <CheckCheck className="h-4 w-4 text-[#1E5BB8]" />
              Mark All Read
            </button>
          ) : undefined
        }
      />

      <MobilePillTabs value={filter} onChange={setFilter} items={FILTERS} />

      {filtered.length === 0 ? (
        <EmptyState title="No Notifications" description="No notifications match this filter." />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={`veena-card p-3.5 flex items-start gap-3 ${
                n.isRead ? "opacity-75" : "border-[#1E5BB8]/30"
              }`}
            >
              <div
                className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                  n.isRead ? "bg-[#F0F5FC] text-[#4E607A]" : "bg-[#E6F0FD] text-[#1E5BB8]"
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#102B50]">{n.title}</p>
                <p className="text-xs text-[#4E607A] mt-0.5">{n.message}</p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-[10px] text-[#7C8CA3]">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-3">
                    {n.linkUrl && (
                      <Link href={n.linkUrl} className="text-xs font-semibold text-[#1E5BB8]">
                        Open →
                      </Link>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markOneRead(n.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#4E607A]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
