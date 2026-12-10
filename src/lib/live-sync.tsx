"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-context";
import { getAccessToken, setAccessToken, type AuthPortal } from "./auth-storage";
import { API_URL, http } from "./http";
import {
  emitLiveSync,
  LIVE_SYNC_EVENT,
  topicsMatch,
  type LiveSyncTopic,
} from "./live-sync-bus";

const LEGACY_TOPIC_EVENTS: [string, LiveSyncTopic[]][] = [
  ["maaad:work-created", ["works", "quotations", "leads", "analytics"]],
  ["maaad:quotation-updated", ["quotations", "leads", "works", "analytics"]],
  ["maaad:lead-updated", ["leads", "follow-ups", "analytics"]],
];

/**
 * Subscribes a section or widget to real-time CRM invalidations (same-tab mutations,
 * cross-tab BroadcastChannel events, backend SSE events, and tab focus recovery).
 */
export function useLiveSync(
  topics: readonly LiveSyncTopic[],
  onSync: () => void,
  options: { enabled?: boolean; debounceMs?: number; refreshOnFocus?: boolean } = {}
): void {
  const { enabled = true, debounceMs = 100, refreshOnFocus = true } = options;
  const callbackRef = useRef(onSync);
  const topicsKey = topics.join("|");

  useEffect(() => {
    callbackRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled) return;
    const subscribed = topicsKey.split("|").filter(Boolean) as LiveSyncTopic[];
    let timer: number | null = null;
    let lastSyncedAt = Date.now();

    const trigger = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        lastSyncedAt = Date.now();
        callbackRef.current();
      }, debounceMs);
    };

    const onLiveEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ topics?: LiveSyncTopic[] }>).detail;
      const incoming = detail?.topics ?? ["*"];
      if (topicsMatch(subscribed, incoming)) trigger();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && refreshOnFocus && Date.now() - lastSyncedAt > 15_000) {
        trigger();
      }
    };

    const onFocusOrOnline = () => {
      if (refreshOnFocus && Date.now() - lastSyncedAt > 15_000) trigger();
    };

    window.addEventListener(LIVE_SYNC_EVENT, onLiveEvent);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onFocusOrOnline);

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener(LIVE_SYNC_EVENT, onLiveEvent);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onFocusOrOnline);
    };
  }, [enabled, debounceMs, refreshOnFocus, topicsKey]);
}

/**
 * Returns a monotonic counter that increments automatically whenever matching CRM topics change.
 * Drop into any `useEffect` dependency list so existing fetches re-run silently without manual reload.
 */
export function useLiveRefreshKey(
  topics: readonly LiveSyncTopic[],
  options: { enabled?: boolean; debounceMs?: number; refreshOnFocus?: boolean } = {}
): number {
  const [refreshKey, setRefreshKey] = useState(0);
  useLiveSync(
    topics,
    () => {
      setRefreshKey((k) => k + 1);
    },
    options
  );
  return refreshKey;
}

/**
 * Portal-level singleton connector: keeps a single authenticated SSE stream open
 * to `/api/events/stream` + bridges BroadcastChannel across browser tabs.
 */
export function LiveSyncConnector({ portal }: { portal: AuthPortal }) {
  const { user } = useAuth();
  const userId = user?.id ?? "";

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("maaad-crm-sync");
    const onMessage = (event: MessageEvent<{ topics?: LiveSyncTopic[] }>) => {
      if (event.data?.topics?.length) {
        emitLiveSync(event.data.topics, false);
      }
    };
    channel.addEventListener("message", onMessage);

    const legacyCleanups = LEGACY_TOPIC_EVENTS.map(([name, mappedTopics]) => {
      const handler = () => emitLiveSync(mappedTopics, true);
      window.addEventListener(name, handler);
      return () => window.removeEventListener(name, handler);
    });

    return () => {
      channel.removeEventListener("message", onMessage);
      channel.close();
      legacyCleanups.forEach((off) => off());
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let activeController: AbortController | null = null;
    let reconnectTimer: number | null = null;
    let backoffMs = 1500;

    async function refreshTokenIfNeeded(): Promise<string | null> {
      try {
        const refreshed = await http.post<{ accessToken: string }>(
          "/auth/refresh",
          undefined,
          { skipAuthRetry: true, portal }
        );
        if (refreshed?.accessToken) {
          setAccessToken(refreshed.accessToken, portal);
          return refreshed.accessToken;
        }
      } catch {
        // Session ended or unavailable.
      }
      return null;
    }

    function scheduleReconnect(delay = backoffMs) {
      if (cancelled) return;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay);
      backoffMs = Math.min(15_000, Math.round(backoffMs * 1.8));
    }

    function parseSseChunk(block: string) {
      let eventName = "message";
      const dataLines: string[] = [];
      for (const rawLine of block.split(/\r?\n/)) {
        if (!rawLine || rawLine.startsWith(":")) continue;
        if (rawLine.startsWith("event:")) {
          eventName = rawLine.slice(6).trim();
        } else if (rawLine.startsWith("data:")) {
          dataLines.push(rawLine.slice(5).trim());
        }
      }
      if (eventName !== "crm:changed" || dataLines.length === 0) return;
      try {
        const parsed = JSON.parse(dataLines.join("\n")) as { topics?: LiveSyncTopic[] };
        if (Array.isArray(parsed.topics) && parsed.topics.length > 0) {
          emitLiveSync(parsed.topics, false);
        }
      } catch {
        // Ignore malformed SSE frames.
      }
    }

    async function connect(retriedAuth = false) {
      if (cancelled) return;
      const token = getAccessToken(portal) ?? (await refreshTokenIfNeeded());
      if (!token || cancelled) {
        scheduleReconnect(5000);
        return;
      }

      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await fetch(`${API_URL}/events/stream`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "text/event-stream",
            "X-Portal": portal,
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (res.status === 401 && !retriedAuth) {
          const fresh = await refreshTokenIfNeeded();
          if (fresh && !cancelled) {
            await connect(true);
            return;
          }
        }

        if (!res.ok || !res.body) {
          scheduleReconnect();
          return;
        }

        backoffMs = 1500;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            parseSseChunk(frame);
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch {
        // Network error or AbortController cancellation.
      }

      if (!cancelled) scheduleReconnect();
    }

    void connect();
    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      activeController?.abort();
    };
  }, [portal, userId]);

  return null;
}
