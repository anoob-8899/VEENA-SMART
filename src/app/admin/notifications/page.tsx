"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { EmptyState, LoadingState } from "@/components/ui/CommonStates";

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsListPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchNotifications() {
    const res = await fetch("/api/notifications");
    if (!res.ok) return null;
    return ((await res.json()) as { notifications: NotificationRow[] }).notifications;
  }

  async function load() {
    setLoading(true);
    const data = await fetchNotifications();
    if (data) setItems(data);
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((data) => {
        if (active && data) setItems(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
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

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-light text-[#102B50]">Notifications</h1>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 veena-btn-secondary text-xs font-semibold"
        >
          <CheckCheck className="h-4 w-4 text-[#1E5BB8]" />
          Mark All Read
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState title="No Notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`veena-card veena-card-hover p-4 flex items-start gap-3 ${
                n.isRead ? "opacity-75" : "border-[#1E5BB8]/35"
              }`}
            >
              <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#102B50]">{n.title}</h3>
                  <span className="text-[11px] text-[#7C8CA3]">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[#4E607A] mt-1">{n.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
