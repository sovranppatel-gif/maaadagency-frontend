export type LiveSyncTopic =
  | "*"
  | "leads"
  | "follow-ups"
  | "visits"
  | "quotations"
  | "purchase-orders"
  | "works"
  | "deliveries"
  | "feedback"
  | "complaints"
  | "payments"
  | "bills"
  | "invoices"
  | "receipts"
  | "client-finances"
  | "clients"
  | "employees"
  | "services"
  | "projects"
  | "notifications"
  | "settings"
  | "whatsapp"
  | "communications"
  | "chat"
  | "files"
  | "analytics"
  | "directory";

export const LIVE_SYNC_EVENT = "maaad:live-sync";
const CHANNEL_NAME = "maaad-crm-sync";

const PATH_TOPICS: [string, LiveSyncTopic[]][] = [
  ["/leads", ["leads", "quotations", "analytics", "follow-ups", "clients"]],
  ["/follow-ups", ["follow-ups", "leads", "quotations", "analytics", "notifications"]],
  ["/visits", ["visits", "leads", "analytics", "notifications"]],
  ["/quotations", ["quotations", "leads", "works", "purchase-orders", "payments", "analytics", "notifications"]],
  ["/purchase-orders", ["purchase-orders", "quotations", "leads", "works", "analytics", "notifications"]],
  ["/works", ["works", "quotations", "leads", "deliveries", "payments", "analytics", "notifications"]],
  ["/deliveries", ["deliveries", "works", "feedback", "analytics", "notifications"]],
  ["/feedback", ["feedback", "deliveries", "leads", "analytics", "notifications"]],
  ["/complaints", ["complaints", "feedback", "works", "analytics", "notifications"]],
  ["/payments", ["payments", "works", "quotations", "client-finances", "receipts", "analytics", "notifications"]],
  ["/bills", ["bills", "invoices", "works", "client-finances", "analytics", "notifications"]],
  ["/receipts", ["receipts", "payments", "client-finances", "analytics"]],
  ["/client-finances", ["client-finances", "payments", "bills", "receipts", "analytics"]],
  ["/clients", ["clients", "directory", "client-finances", "leads", "projects", "analytics"]],
  ["/employees", ["employees", "directory", "analytics"]],
  ["/services", ["services", "directory"]],
  ["/projects", ["projects", "works", "analytics"]],
  ["/notifications", ["notifications"]],
  ["/settings", ["settings", "purchase-orders"]],
  ["/whatsapp", ["whatsapp", "leads", "clients", "analytics", "notifications"]],
  ["/communications", ["communications", "notifications"]],
  ["/chat", ["chat", "notifications"]],
  ["/files", ["files", "works", "deliveries", "purchase-orders", "payments", "complaints"]],
  ["/execution-workflows", ["works", "services"]],
];

export function inferTopicsFromPath(path: string): LiveSyncTopic[] {
  const clean = path.split("?")[0];
  for (const [prefix, topics] of PATH_TOPICS) {
    if (clean === prefix || clean.startsWith(`${prefix}/`)) return topics;
  }
  return ["analytics"];
}

export function shouldSkipMutationBroadcast(path: string): boolean {
  const clean = path.split("?")[0];
  return (
    clean.startsWith("/auth/login") ||
    clean.startsWith("/auth/refresh") ||
    clean.startsWith("/auth/logout") ||
    clean.startsWith("/auth/forgot-password") ||
    clean.startsWith("/auth/firebase-token") ||
    clean.startsWith("/events")
  );
}

let broadcastChannel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return broadcastChannel;
}

export function emitLiveSync(topics: LiveSyncTopic[], crossTab = true): void {
  if (typeof window === "undefined") return;
  const unique = [...new Set(topics)];
  if (unique.length === 0) return;

  window.dispatchEvent(new CustomEvent(LIVE_SYNC_EVENT, { detail: { topics: unique } }));

  if (unique.includes("notifications") || unique.includes("*")) {
    window.dispatchEvent(new Event("employee-notifications-updated"));
  }

  if (crossTab) {
    try {
      getChannel()?.postMessage({ topics: unique, ts: Date.now() });
    } catch {
      // Ignore BroadcastChannel serialization/closed-context errors.
    }
  }
}

export function topicsMatch(subscribed: readonly LiveSyncTopic[], incoming: readonly LiveSyncTopic[]): boolean {
  if (subscribed.includes("*") || incoming.includes("*")) return true;
  return subscribed.some((t) => incoming.includes(t));
}
