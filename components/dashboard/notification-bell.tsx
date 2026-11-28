"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Inbox, LoaderCircle } from "lucide-react";
import { toMillis, useUserNotifications } from "@/lib/hooks/use-user-notifications";
import { postWalletAction } from "@/lib/firebase/wallet-api";

function relativeTime(value: unknown): string {
  const ms = toMillis(value);
  if (!ms) return "";

  const diff = Date.now() - ms;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(ms).toLocaleDateString();
}

export function NotificationBell() {
  const { notifications, unreadCount, loading, error } = useUserNotifications();
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleMarkAllRead() {
    if (marking || unreadCount === 0) return;

    setMarking(true);
    try {
      await postWalletAction("/api/wallet/notifications", {
        action: "mark_all_read",
      });
    } catch {
      // The realtime listener reconciles state; nothing intrusive to surface.
    } finally {
      setMarking(false);
    }
  }

  const recent = notifications.slice(0, 20);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#e6e8f0] text-slate-500 transition hover:bg-slate-50"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#e6e8f0] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-bold text-slate-900">Notifications</p>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={marking || unreadCount === 0}
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-indigo-600 transition hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-300"
            >
              {marking ? (
                <LoaderCircle size={13} className="animate-spin" />
              ) : (
                <CheckCheck size={13} />
              )}
              Mark all read
            </button>
          </div>

          <div className="max-h-[360px] overflow-y-auto">
            {loading ? (
              <p className="px-4 py-8 text-center text-[12.5px] text-slate-400">
                Loading…
              </p>
            ) : error ? (
              <p className="px-4 py-8 text-center text-[12.5px] text-rose-500">{error}</p>
            ) : recent.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Inbox size={22} className="text-slate-300" />
                <p className="text-[12.5px] text-slate-500">You have no notifications yet.</p>
              </div>
            ) : (
              recent.map((notification) => (
                <div
                  key={notification.id}
                  className={`flex gap-3 border-b border-slate-50 px-4 py-3 last:border-b-0 ${
                    notification.read === true ? "" : "bg-indigo-50/40"
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      notification.read === true ? "bg-slate-200" : "bg-indigo-500"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-slate-800">
                      {notification.title || "Notification"}
                    </p>
                    {notification.message && (
                      <p className="mt-0.5 text-[12px] leading-snug text-slate-500">
                        {notification.message}
                      </p>
                    )}
                    <p className="mt-1 text-[10.5px] text-slate-400">
                      {relativeTime(notification.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
