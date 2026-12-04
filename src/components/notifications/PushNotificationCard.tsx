"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { getCommunicationStatus } from "@/lib/api/communications";
import { getNotificationPreferences, updateNotificationPreferences } from "@/lib/api/notifications";
import {
  disableWebPushNotifications,
  enableWebPushNotifications,
  getBrowserNotificationPermission,
  getStoredFcmToken,
} from "@/lib/firebase/messaging";
import type { CommunicationStatus, NotificationPreferences } from "@/lib/types";

export function PushNotificationCard() {
  const [status, setStatus] = useState<CommunicationStatus | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    inApp: true,
    push: true,
    email: true,
    mutedEvents: [],
  });
  const [activeDevices, setActiveDevices] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [hasToken, setHasToken] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getCommunicationStatus(), getNotificationPreferences()])
      .then(([comm, prefRes]) => {
        setPermission(getBrowserNotificationPermission());
        setHasToken(Boolean(getStoredFcmToken()));
        setStatus(comm);
        setPrefs(prefRes.preferences);
        setActiveDevices(prefRes.activeDevices);
      })
      .catch(() => {
        setPermission(getBrowserNotificationPermission());
        setHasToken(Boolean(getStoredFcmToken()));
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleEnablePush() {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await enableWebPushNotifications();
      setPermission(getBrowserNotificationPermission());
      if (res.ok && res.token) {
        setHasToken(true);
        const prefRes = await getNotificationPreferences().catch(() => null);
        if (prefRes) setActiveDevices(prefRes.activeDevices);
        setFeedback("Browser push notifications enabled for this device.");
      } else {
        setError(res.reason || "Unable to enable push notifications.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register push token.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisablePush() {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await disableWebPushNotifications();
      setHasToken(false);
      const prefRes = await getNotificationPreferences().catch(() => null);
      if (prefRes) setActiveDevices(prefRes.activeDevices);
      setFeedback("Push notifications disabled on this browser.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove device token.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleChannel(field: "inApp" | "push" | "email") {
    const nextVal = !prefs[field];
    setPrefs((prev) => ({ ...prev, [field]: nextVal }));
    try {
      const res = await updateNotificationPreferences({ [field]: nextVal });
      setPrefs(res.preferences);
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [field]: !nextVal }));
      setError(err instanceof Error ? err.message : "Could not save notification preference.");
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent">
            {hasToken && permission === "granted" ? (
              <BellRing className="h-5 w-5" />
            ) : (
              <Bell className="h-5 w-5" />
            )}
          </span>
          <div>
            <h2 className="text-sm font-bold text-fg">Push &amp; Delivery Preferences</h2>
            <p className="mt-0.5 text-xs text-muted">
              Opt in to instant browser alerts for lead assignments, quotations, work updates, chat, and payments.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasToken && permission === "granted" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisablePush()}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg hover:bg-surface-2 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellOff className="h-3.5 w-3.5" />}
              Disable on This Browser
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || permission === "unsupported"}
              onClick={() => void handleEnablePush()}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
              Enable Browser Push Alerts
            </button>
          )}
        </div>
      </div>

      {!loading && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium text-fg">
            Browser permission: <strong>{permission}</strong>
          </span>
          <span className="rounded-full bg-surface-2 px-2.5 py-1 font-medium text-fg">
            Registered devices: <strong>{activeDevices}</strong>
          </span>
          {status && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                status.firebaseConfigured
                  ? "bg-success-soft text-success"
                  : "bg-warning-soft text-warning"
              }`}
            >
              {status.firebaseConfigured ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <ShieldAlert className="h-3 w-3" />
              )}
              {status.firebaseConfigured ? "FCM Server Ready" : "FCM Server Pending Config"}
            </span>
          )}
        </div>
      )}

      {feedback && (
        <p role="status" className="rounded-control border border-success/30 bg-success-soft px-3 py-2 text-xs text-success">
          {feedback}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-2.5 border-t border-border pt-3 sm:grid-cols-3">
        {(
          [
            { key: "inApp", label: "In-App Alerts", desc: "Real-time CRM feed & badge" },
            { key: "push", label: "Push Notifications", desc: "Desktop / mobile Web Push" },
            { key: "email", label: "CRM Email Copies", desc: "Automated system updates" },
          ] as const
        ).map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-control border border-border bg-surface-2/50 px-3 py-2.5"
          >
            <div>
              <p className="text-xs font-bold text-fg">{item.label}</p>
              <p className="text-[11px] text-muted">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs[item.key])}
              onChange={() => void toggleChannel(item.key)}
              className="h-4 w-4 accent-accent"
            />
          </label>
        ))}
      </div>
    </Card>
  );
}
