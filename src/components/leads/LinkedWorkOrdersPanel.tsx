"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ClipboardCheck, Loader2, Lock } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { useAuth } from "@/lib/auth-context";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { getWorksPage } from "@/lib/api/works";
import { formatDate } from "@/lib/format";
import type { Work } from "@/lib/types";

export function LinkedWorkOrdersPanel({
  leadId,
  audience,
  resolveEmployeeName,
}: {
  leadId: string;
  audience: "admin" | "employee";
  resolveEmployeeName?: (employeeId?: string) => string | undefined;
}) {
  const { user } = useAuth();
  const [works, setWorks] = useState<Work[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const liveKey = useLiveRefreshKey(["works", "quotations", "purchase-orders", "leads", "deliveries"]);

  useEffect(() => {
    let active = true;
    const loadWorks = () => {
      getWorksPage({ leadId, page: 1, limit: 20 })
        .then(({ works: rows }) => {
          if (!active) return;
          setWorks(rows);
          setError("");
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Could not load linked work orders.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    loadWorks();
    window.addEventListener("crm-work-updated", loadWorks);
    return () => {
      active = false;
      window.removeEventListener("crm-work-updated", loadWorks);
    };
  }, [leadId, liveKey]);

  return (
    <Card>
      <CardHeader
        title="Linked Work Orders"
        subtitle="Execution orders are managed independently of Lead Sales ownership."
      />

      {error && (
        <p role="status" className="rounded-control bg-warning-soft p-3 text-xs text-warning">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading work orders…
        </div>
      ) : works.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-2/60 px-4 py-5 text-sm text-muted">
          No Work Orders converted or linked to this lead yet.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {works.map((work) => {
            const isAssignedExecutor =
              audience === "employee" &&
              Boolean(user?.employeeId && work.employeeId && String(work.employeeId) === String(user.employeeId));
            const canOpenTask = audience === "admin" || isAssignedExecutor;
            const assigneeLabel =
              audience === "admin"
                ? resolveEmployeeName?.(work.employeeId)
                : isAssignedExecutor
                  ? `${user?.name ?? "You"} (Your Task)`
                  : work.teamDepartment
                    ? `${work.teamDepartment} Team`
                    : work.employeeId
                      ? "Execution Team Assigned"
                      : "Unassigned";
            const detailHref = audience === "admin"
              ? `/master-admin/work/${work.id}`
              : `/employee/tasks/${work.code ?? work.id}`;
            return (
              <li key={work.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {canOpenTask ? (
                    <Link href={detailHref} className="inline-flex max-w-full items-center gap-1.5 truncate font-semibold text-fg hover:text-accent">
                      <span className="truncate">{work.code ? `${work.code} · ` : ""}{work.title}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    </Link>
                  ) : (
                    <p className="inline-flex max-w-full items-center gap-1.5 truncate font-semibold text-fg">
                      <span className="truncate">{work.code ? `${work.code} · ` : ""}{work.title}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted">
                        <Lock className="h-2.5 w-2.5" aria-hidden /> View-only
                      </span>
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-muted">
                    {work.service}
                    {work.quotationNumber ? ` · From ${work.quotationNumber}${work.quotationVersion ? ` v${work.quotationVersion}` : ""}` : ""}
                    {assigneeLabel ? ` · ${assigneeLabel}` : ""}
                    {work.deadline ? ` · Due ${formatDate(work.deadline)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PriorityBadge priority={work.priority} />
                  <StatusBadge status={work.status} />
                  <span className="inline-flex items-center gap-1 font-num text-xs font-semibold text-muted tabular-nums">
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden />
                    {work.progress}%
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
