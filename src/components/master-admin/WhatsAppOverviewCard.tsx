"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle, Settings2, Wifi } from "lucide-react";
import { Card } from "./ui/Card";
import { getNotifications } from "@/lib/api/notifications";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/lib/types";

export function WhatsAppOverviewCard({
  connected,
  messagesToday,
  activeChats,
  newLeads,
  unread,
}: {
  connected: boolean;
  messagesToday: number;
  activeChats: number;
  newLeads: number;
  unread: number;
}) {
  const [activity, setActivity] = useState<AppNotification[]>([]);
  const liveKey = useLiveRefreshKey(["whatsapp", "notifications", "leads"]);

  useEffect(() => {
    getNotifications("WhatsApp").then(setActivity).catch(() => setActivity([]));
  }, [liveKey]);

  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-success-soft text-success">
            <MessageCircle className="h-4 w-4" aria-hidden />
          </span>
          <h3 className="text-base font-bold text-fg">WhatsApp Business API</h3>
        </div>
        <span
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase",
            connected ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
          )}
        >
          <Wifi className="h-3 w-3" aria-hidden />
          {connected ? "Connected" : "Disconnected"}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {[
          { label: "Messages Today", value: messagesToday },
          { label: "Active Chats", value: activeChats },
          { label: "New Leads", value: newLeads },
          { label: "Unread Messages", value: unread },
        ].map((m) => (
          <div key={m.label} className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="font-num text-xl font-extrabold text-fg tabular-nums">{m.value}</p>
            <p className="mt-0.5 text-xs font-medium text-muted">{m.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Link
          href="/master-admin/whatsapp"
          className="flex flex-1 items-center justify-center gap-2 rounded-control bg-accent px-3 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover"
        >
          <MessageCircle className="h-4 w-4" aria-hidden />
          Open WhatsApp Inbox
        </Link>
        <Link
          href="/master-admin/settings?tab=whatsapp"
          className="flex flex-1 items-center justify-center gap-2 rounded-control border border-border bg-surface px-3 py-2.5 text-sm font-bold text-fg transition-colors hover:bg-surface-2"
        >
          <Settings2 className="h-4 w-4 text-muted" aria-hidden />
          Configure API
        </Link>
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <p className="label-caps mb-2">Live Activity</p>
        <ul className="space-y-3">
          {activity.length === 0 && <li className="text-sm text-muted">No recent activity.</li>}
          {activity.slice(0, 4).map((a) => (
            <li key={a.id} className="flex gap-3 text-sm">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-fg">{a.title}</p>
                <p className="text-xs text-muted">{formatTime(a.timestamp)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
