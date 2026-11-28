"use client";

import { useMemo, useState } from "react";
import { CheckCheck, Inbox, LoaderCircle } from "lucide-react";
import {
  formatNotificationTime,
  useUserNotifications,
} from "@/lib/hooks/use-user-notifications";
import { postWalletAction } from "@/lib/firebase/wallet-api";

type Filter = "all" | "unread";

export default function AllNotificationsPage() {
  const { notifications, unreadCount, loading, error } = useUserNotifications();
  const [filter, setFilter] = useState<Filter>("all");
  const [marking, setMarking] = useState(false);

  const visible = useMemo(
    () =>
      filter === "unread"
        ? notifications.filter((notification) => notification.read !== true)
        : notifications,
    [filter, notifications],
  );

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

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-bold text-slate-900">Notifications</h2>
          <p className="mt-0.5 text-[12.5px] text-slate-500">
            Every wallet, funding, security, and account update in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={marking || unreadCount === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6e8f0] bg-white px-3.5 py-2.5 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {marking ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <CheckCheck size={15} />
          )}
          Mark all read
        </button>
      </div>

      <div className="mt-5 flex gap-2">
        {(["all", "unread"] as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
              filter === key
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-inset ring-[#e6e8f0] hover:bg-slate-50"
            }`}
          >
            {key === "all" ? "All" : `Unread${unreadCount ? ` (${unreadCount})` : ""}`}
          </button>
        ))}
      </div>

      <div className="dash-card mt-4 p-2 sm:p-3">
        {loading ? (
          <p className="px-4 py-12 text-center text-[12.5px] text-slate-400">
            Loading your notifications…
          </p>
        ) : error ? (
          <p className="px-4 py-12 text-center text-[12.5px] text-rose-500">{error}</p>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
              <Inbox size={26} className="text-slate-400" />
            </div>
            <p className="mt-4 text-[15px] font-bold text-slate-700">
              {filter === "unread" ? "You're all caught up" : "No notifications yet"}
            </p>
            <p className="mt-1.5 max-w-[360px] text-[12.5px] text-slate-500">
              Wallet activity, funding, and account updates will appear here as they
              happen.
            </p>
          </div>
        ) : (
          <ul>
            {visible.map((notification) => (
              <li
                key={notification.id}
                className={`flex gap-3 rounded-xl px-3 py-3.5 ${
                  notification.read === true ? "" : "bg-indigo-50/40"
                }`}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    notification.read === true ? "bg-slate-200" : "bg-indigo-500"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px] font-semibold text-slate-800">
                      {notification.title || "Notification"}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatNotificationTime(notification.createdAt)}
                    </span>
                  </div>
                  {notification.message && (
                    <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500">
                      {notification.message}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="mt-10 pb-4 text-center text-[11.5px] text-slate-400">
        © 2026 Qfstier-4bwallet. All rights reserved.
      </footer>
    </div>
  );
}
