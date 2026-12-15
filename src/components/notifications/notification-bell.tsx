"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { NotificationRecord } from "@/lib/notifications/types";

const MAX_ITEMS = 20;

/** Chuông thông báo realtime: INSERT mới đẩy lên đầu, badge tăng ngay. */
export function NotificationBell({ userId }: { userId: string }) {
  const router = useRouter();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (cancelled) return;
          const incoming = payload.new as NotificationRecord;
          setItems((prev) => {
            // Vừa GET vừa nhận realtime có thể trùng id — giữ 1 bản.
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, MAX_ITEMS);
          });
          setUnread((u) => u + 1);
        }
      )
      .subscribe();

    fetch("/api/notifications")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(Array.isArray(d.items) ? d.items.slice(0, MAX_ITEMS) : []);
        setUnread(typeof d.unreadCount === "number" ? d.unreadCount : 0);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  async function markAll() {
    await fetch("/api/notifications", { method: "PATCH" }).catch(() => undefined);
    setItems((prev) =>
      prev.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() }))
    );
    setUnread(0);
  }

  function safeHref(href: string | null): string | null {
    // Khóa lần 2 ở client: chỉ path nội bộ mới điều hướng.
    if (href && href.startsWith("/") && !href.startsWith("//")) return href;
    return null;
  }

  async function openItem(n: NotificationRecord) {
    fetch(`/api/notifications/${n.id}/read`, { method: "POST" }).catch(() => undefined);
    setItems((prev) =>
      prev.map((x) =>
        x.id === n.id && !x.read_at ? { ...x, read_at: new Date().toISOString() } : x
      )
    );
    setUnread((u) => (n.read_at ? u : Math.max(0, u - 1)));
    setOpen(false);
    const href = safeHref(n.href);
    if (href) router.push(href);
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Thông báo"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded px-2 py-1.5 hover:bg-muted"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 rounded-full bg-destructive px-1 text-[10px] leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute left-0 z-50 mt-1 w-80 rounded-md border border-border bg-card p-2 text-left shadow-lg">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-xs font-medium">Thông báo</span>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="text-xs underline">
                Đánh dấu đã đọc tất cả
              </button>
            )}
          </div>
          {items.length === 0 && (
            <p className="px-1 py-2 text-xs text-muted-foreground">Chưa có thông báo nào.</p>
          )}
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => openItem(n)}
                  className={`w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted ${n.read_at ? "text-muted-foreground" : "font-medium"}`}
                >
                  <div>{n.title}</div>
                  {n.body && <div className="font-normal text-muted-foreground">{n.body}</div>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
