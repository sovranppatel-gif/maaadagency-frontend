"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ClipboardList, RotateCcw, Search } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/http";
import { getWorksPage } from "@/lib/api/works";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate } from "@/lib/format";
import type { Priority, Work, WorkStatus } from "@/lib/types";

const pageSize = 12;
const workStatuses: WorkStatus[] = [
  "ASSIGNED",
  "IN_PROGRESS",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "APPROVED",
  "COMPLETED",
];
const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

function formatTasksError(reason: unknown): string {
  if (reason instanceof ApiError) {
    if (reason.status === 401) {
      return "Your session expired. Please sign in again to view your assigned work.";
    }
    if (reason.status === 403) {
      return reason.message || "Your employee account is inactive or lacks access to assigned tasks.";
    }
    return reason.message || `Could not load assigned tasks (HTTP ${reason.status}).`;
  }
  return reason instanceof Error ? reason.message : "Could not load your tasks.";
}

export default function EmployeeTasksPage() {
  const { user, loading: authLoading } = useAuth();
  const [works, setWorks] = useState<Work[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<WorkStatus | "All">("All");
  const [priority, setPriority] = useState<Priority | "All">("All");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useLiveSync(["works", "quotations", "deliveries", "complaints"], () => {
    setRefreshKey((k) => k + 1);
  });

  useEffect(() => {
    if (authLoading || !user?.employeeId) return;

    let active = true;
    getWorksPage({ page, limit: pageSize, search: search.trim(), status, priority, sort: "deadline" })
      .then(({ works: result, meta }) => {
        if (!active) return;
        setWorks(result);
        setTotalPages(meta.totalPages);
        setError("");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setWorks([]);
        setError(formatTasksError(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user?.employeeId, page, search, status, priority, refreshKey]);

  function updateFilter(update: () => void) {
    setPage(1);
    setLoading(true);
    setError("");
    update();
  }

  function handleRetry() {
    setLoading(true);
    setError("");
    setRefreshKey((n) => n + 1);
  }

  const hasActiveFilters = Boolean(search.trim() || status !== "All" || priority !== "All");

  if (!authLoading && !user?.employeeId) {
    return (
      <div role="alert" className="rounded-card border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
        No active employee profile is linked to this login account. Contact your Master Admin.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Work deliverables assigned to your account, ordered by deadline.</p>
        <button
          type="button"
          onClick={handleRetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Refresh
        </button>
      </div>

      <Card padded={false} className="p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-control border border-border bg-surface-2 px-3 py-2 sm:min-w-56">
            <Search className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(event) => updateFilter(() => setSearch(event.target.value))}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
            />
          </label>
          <select
            value={status}
            onChange={(event) => updateFilter(() => setStatus(event.target.value as WorkStatus | "All"))}
            aria-label="Filter tasks by status"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All statuses</option>
            {workStatuses.map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(event) => updateFilter(() => setPriority(event.target.value as Priority | "All"))}
            aria-label="Filter tasks by priority"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All priorities</option>
            {priorities.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((item) => (
              <div key={item} className="skeleton h-20" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-start gap-3 p-5 sm:p-6">
            <div className="flex items-start gap-2.5 text-danger">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <div>
                <p className="text-sm font-bold">Could not load assigned work orders</p>
                <p className="mt-1 text-xs opacity-90">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry
            </button>
          </div>
        ) : works.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              icon={ClipboardList}
              title={hasActiveFilters ? "No tasks match these filters" : "No tasks assigned yet"}
              description={
                hasActiveFilters
                  ? "Try broadening your search or resetting status filters."
                  : "Assigned production deliverables will appear here."
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="whitespace-nowrap px-4 py-3">Task</th>
                    <th className="whitespace-nowrap px-4 py-3">Client / Service</th>
                    <th className="whitespace-nowrap px-4 py-3">Priority</th>
                    <th className="whitespace-nowrap px-4 py-3">Deadline</th>
                    <th className="whitespace-nowrap px-4 py-3">Progress</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {works.map((work) => {
                    const progress = Math.min(100, Math.max(0, work.executionWorkflow?.workflowType && work.executionWorkflow.workflowType !== "GENERAL" ? work.executionSummary?.overallProgress ?? 0 : work.progress));
                    return (
                      <tr key={work.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                        <td className="px-4 py-3">
                          <Link href={`/employee/tasks/${work.code ?? work.id}`} className="group block">
                            <p className="max-w-[240px] truncate font-bold text-fg group-hover:text-accent">{work.title}</p><p className="text-[10px] text-muted">Delivery: {work.deliverySummary?.status?.replaceAll("_"," ") || "Not Recorded"}</p><p className="text-[10px] text-muted">{work.executionWorkflow?.workflowType?.replaceAll("_"," ") || "GENERAL"} ? {work.executionSummary?.currentStage?.name || "Work execution"} ? {work.operationalAssignments?.filter((item) => item.status === "ACTIVE").map((item) => item.scope).join(", ") || "Primary work responsibility"}</p>
                            <p className="font-num text-xs text-muted">{work.code ?? "TASK"}</p>
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-fg">{work.clientName}</p>
                          {work.service && <p className="text-xs text-muted">{work.service}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3"><PriorityBadge priority={work.priority} /></td>
                        <td className="whitespace-nowrap px-4 py-3 font-num text-xs text-muted tabular-nums">{formatDate(work.deadline)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                              <div className={progress === 100 ? "h-full rounded-full bg-success" : "h-full rounded-full bg-accent"} style={{ width: `${progress}%` }} />
                            </div>
                            <span className="font-num text-xs font-semibold text-muted tabular-nums">{progress}%</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3"><StatusBadge status={work.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-border md:hidden">
              {works.map((work) => {
                const progress = Math.min(100, Math.max(0, work.executionWorkflow?.workflowType && work.executionWorkflow.workflowType !== "GENERAL" ? work.executionSummary?.overallProgress ?? 0 : work.progress));
                return (
                  <li key={work.id}>
                    <Link href={`/employee/tasks/${work.code ?? work.id}`} className="block p-4 transition-colors hover:bg-surface-2/60">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold text-fg">{work.title}</h2><p className="text-xs text-muted">Delivery: {work.deliverySummary?.status?.replaceAll("_"," ") || "Not Recorded"}</p><p className="text-xs text-muted">{work.executionWorkflow?.workflowType?.replaceAll("_"," ") || "GENERAL"} ? {work.executionSummary?.currentStage?.name} ? {work.operationalAssignments?.filter((item) => item.status === "ACTIVE").map((item) => item.scope).join(", ") || "Primary work responsibility"}</p>
                          <p className="mt-0.5 text-xs text-muted">
                            {work.code ?? "Task"} · {work.clientName}
                          </p>
                        </div>
                        <StatusBadge status={work.status} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <PriorityBadge priority={work.priority} />
                        <span className="font-num text-xs text-muted tabular-nums">Due {formatDate(work.deadline)}</span>
                        <span className="font-num text-xs font-semibold text-fg tabular-nums">{progress}%</span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {!loading && !error && totalPages > 1 && (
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
