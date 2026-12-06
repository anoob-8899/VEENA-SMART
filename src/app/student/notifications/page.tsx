"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck } from "lucide-react";
import { EmptyState, LoadingState } from "@/components/ui/CommonStates";

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl?: string | null;
  createdAt: string;
}

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "UNREAD", label: "Unread" },
  { key: "BOOKING", label: "Bookings & Queue" },
  { key: "ASSIGNMENT", label: "Vehicle & Instructor" },
  { key: "PAYMENT", label: "Payments" },
  { key: "APPROVAL", label: "Approvals" },
];

export default function StudentNotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/notifications");
    if (res.ok) {
      setItems(((await res.json()) as { notifications: NotificationRow[] }).notifications);
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { notifications: NotificationRow[] } | null) => {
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
    load();
  }

  async function markOneRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }

  if (loading) return <LoadingState />;

  const unreadCount = items.filter((i) => !i.isRead).length;
  const filtered = items.filter((n) => {
    if (filter === "ALL") return true;
    if (filter === "UNREAD") return !n.isRead;
    return n.type === filter;
  });

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-[#102B50]">Notifications</h1>
          <p className="text-sm text-[#4E607A]">
            {unreadCount > 0 ? `${unreadCount} unread notification(s)` : "All caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold self-start"
          >
            <CheckCheck className="h-4 w-4 text-[#1E5BB8]" />
            Mark All Read
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
              filter === f.key
                ? "bg-[#1E5BB8] text-white"
                : "bg-white/70 text-[#102B50] border border-white/80 hover:bg-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No Notifications" description="No notifications match this filter." />
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={`veena-card veena-card-hover p-4 flex items-start gap-3 ${
                n.isRead ? "opacity-75" : "border-[#1E5BB8]/35"
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  n.isRead ? "bg-[#F0F5FC] text-[#4E607A]" : "bg-[#E6F0FD] text-[#1E5BB8]"
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#102B50]">{n.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#F0F5FC] text-[10px] font-semibold text-[#4E607A]">
                      {n.type}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#7C8CA3]">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[#4E607A] mt-1">{n.message}</p>
                <div className="flex items-center gap-3 mt-2">
                  {n.linkUrl && (
                    <Link
                      href={n.linkUrl}
                      className="text-xs font-semibold text-[#1E5BB8] hover:text-[#102B50]"
                    >
                      Open section →
                    </Link>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markOneRead(n.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#4E607A] hover:text-[#102B50]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
