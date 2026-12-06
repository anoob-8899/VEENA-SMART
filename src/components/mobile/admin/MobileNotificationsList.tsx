"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { EmptyState, LoadingState } from "@/components/ui/CommonStates";
import { MobilePageHeader } from "@/components/mobile/MobilePrimitives";

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export function MobileNotificationsList() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    const res = await fetch("/api/notifications");
    if (!res.ok) return null;
    return ((await res.json()) as { notifications: NotificationRow[] }).notifications;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const data = await fetchNotifications();
    if (data) setItems(data);
    setLoading(false);
  }, [fetchNotifications]);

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
  }, [fetchNotifications]);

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
    await load();
  }

  if (loading) return <LoadingState label="Loading notifications..." />;

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-4">
      <MobilePageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread updates` : "You are all caught up."}
        action={
          items.length > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="w-full min-h-[40px] veena-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <CheckCheck className="h-4 w-4 text-[#1E5BB8]" />
              Mark All Read
            </button>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <EmptyState title="No Notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.isRead) markOneRead(n.id);
              }}
              className={`w-full text-left veena-card p-3.5 flex items-start gap-3 ${
                n.isRead ? "opacity-75" : "border-[#1E5BB8]/40 bg-white"
              }`}
            >
              <div className="h-9 w-9 rounded-xl bg-[#E6F0FD] text-[#1E5BB8] flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#102B50] leading-snug">{n.title}</h3>
                  {!n.isRead && (
                    <span className="h-2 w-2 rounded-full bg-[#1E5BB8] shrink-0 mt-1.5" />
                  )}
                </div>
                <p className="text-xs text-[#4E607A] mt-1 leading-relaxed">{n.message}</p>
                <p className="text-[10px] text-[#7C8CA3] mt-1.5">
                  {new Date(n.createdAt).toLocaleString("en-IN")}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
