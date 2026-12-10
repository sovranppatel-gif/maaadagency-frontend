"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck, ExternalLink, Loader2 } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { PushNotificationCard } from "@/components/notifications/PushNotificationCard";
import { getNotificationsPage, markAllRead, markRead } from "@/lib/api/notifications";
import { formatDateTime, timeAgo } from "@/lib/format";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type { AppNotification, NotificationCategory } from "@/lib/types";

const pageSize = 15;
type CategoryFilter = NotificationCategory | "All";
type ReadFilter = "All" | "Unread";

function safeEmployeeHref(href?: string) {
  if (!href) return undefined;
  return /^\/employee\/(leads|tasks)\/[A-Za-z0-9_-]+$/.test(href) ? href : undefined;
}

export default function EmployeeNotificationsPage() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [unread, setUnread] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [readFilter, setReadFilter] = useState<ReadFilter>("All");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState("");
  const liveKey = useLiveRefreshKey(["notifications", "leads", "works", "quotations", "deliveries", "feedback", "complaints", "payments"]);

  useEffect(() => {
    let active = true;
    getNotificationsPage({
      page,
      limit: pageSize,
      category,
      unreadOnly: readFilter === "Unread",
    })
      .then(({ notifications: result, meta }) => {
        if (!active) return;
        setNotifications(result);
        setTotalPages(meta.totalPages);
        setUnread(meta.unread);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load notifications.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, category, readFilter, liveKey]);

  function reloadAfterFilter(update: () => void) {
    setPage(1);
    setLoading(true);
    setError("");
    update();
  }

  async function toggleRead(notification: AppNotification) {
    setSavingId(notification.id);
    setError("");
    try {
      await markRead(notification.id, !notification.read);
      window.dispatchEvent(new Event("employee-notifications-updated"));
      setLoading(true);
      const { notifications: result, meta } = await getNotificationsPage({
        page,
        limit: pageSize,
        category,
        unreadOnly: readFilter === "Unread",
      });
      setNotifications(result);
      setTotalPages(meta.totalPages);
      setUnread(meta.unread);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update notification.");
    } finally {
      setSavingId("");
      setLoading(false);
    }
  }

  async function readAll() {
    setSavingAll(true);
    setError("");
    try {
      await markAllRead();
      window.dispatchEvent(new Event("employee-notifications-updated"));
      setLoading(true);
      const { notifications: result, meta } = await getNotificationsPage({
        page,
        limit: pageSize,
        category,
        unreadOnly: readFilter === "Unread",
      });
      setNotifications(result);
      setTotalPages(meta.totalPages);
      setUnread(meta.unread);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not mark notifications as read.");
    } finally {
      setSavingAll(false);
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {unread} unread notification{unread === 1 ? "" : "s"} addressed to your account.
        </p>
        <button
          type="button"
          onClick={readAll}
          disabled={savingAll || unread === 0}
          className="inline-flex items-center justify-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
        >
          {savingAll ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCheck className="h-4 w-4 text-muted" aria-hidden />}
          Mark all read
        </button>
      </section>

      <PushNotificationCard />

      <Card padded={false} className="p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="sr-only" htmlFor="notification-category">
            Filter by category
          </label>
          <select
            id="notification-category"
            value={category}
            onChange={(event) => reloadAfterFilter(() => setCategory(event.target.value as CategoryFilter))}
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All categories</option>
            <option value="Work">Work</option>
            <option value="WhatsApp">WhatsApp</option>
            <option value="System">System</option>
          </select>
          <label className="sr-only" htmlFor="notification-read-state">
            Filter by read status
          </label>
          <select
            id="notification-read-state"
            value={readFilter}
            onChange={(event) => reloadAfterFilter(() => setReadFilter(event.target.value as ReadFilter))}
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All notifications</option>
            <option value="Unread">Unread only</option>
          </select>
        </div>
      </Card>

      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading notifications…
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState icon={Bell} title="You’re all caught up" description="New assignments and updates for you will appear here." />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {notifications.map((notification) => {
              const href = safeEmployeeHref(notification.href);
              return (
                <li key={notification.id} className={cn("p-4 sm:px-5", !notification.read && "bg-accent-soft/50")}>
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control",
                        notification.read ? "bg-surface-2 text-muted" : "bg-accent-soft text-accent"
                      )}
                    >
                      <Bell className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-fg">{notification.title}</h2>
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          {notification.category}
                        </span>
                        {!notification.read && <span className="h-2 w-2 rounded-full bg-accent" aria-label="Unread" />}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-muted">{notification.description}</p>
                      <p className="mt-2 font-num text-[11px] text-subtle" title={formatDateTime(notification.timestamp)}>
                        {timeAgo(notification.timestamp)}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {href && (
                          <Link href={href} className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:text-accent-hover">
                            Open assigned item <ExternalLink className="h-3 w-3" aria-hidden />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => void toggleRead(notification)}
                          disabled={savingId === notification.id || savingAll}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-fg disabled:opacity-50"
                        >
                          {savingId === notification.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
                          Mark as {notification.read ? "unread" : "read"}
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!loading && totalPages > 1 && (
          <EmployeePagination
            page={page}
            totalPages={totalPages}
            onChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        )}
      </Card>
    </div>
  );
}
