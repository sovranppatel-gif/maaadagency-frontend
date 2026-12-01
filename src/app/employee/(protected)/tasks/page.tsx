"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Search } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { getWorksPage } from "@/lib/api/works";
import { formatDate } from "@/lib/format";
import type { Priority, Work, WorkStatus } from "@/lib/types";

const pageSize = 12;
const workStatuses: WorkStatus[] = ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "CHANGES_REQUESTED", "APPROVED", "COMPLETED"];
const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export default function EmployeeTasksPage() {
  const [works, setWorks] = useState<Work[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<WorkStatus | "All">("All");
  const [priority, setPriority] = useState<Priority | "All">("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getWorksPage({ page, limit: pageSize, search: search.trim(), status, priority, sort: "deadline" })
      .then(({ works: result, meta }) => {
        if (!active) return;
        setWorks(result);
        setTotalPages(meta.totalPages);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your tasks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, status, priority]);

  function updateFilter(update: () => void) {
    setPage(1);
    setLoading(true);
    setError("");
    update();
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">Work deliverables assigned to your account, ordered by deadline.</p>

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

      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((item) => (
              <div key={item} className="skeleton h-20" />
            ))}
          </div>
        ) : works.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              icon={ClipboardList}
              title={search || status !== "All" || priority !== "All" ? "No tasks match these filters" : "No tasks assigned yet"}
              description={search || status !== "All" || priority !== "All" ? "Try broadening your search or resetting status filters." : "Assigned production deliverables will appear here."}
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
                    const progress = Math.min(100, Math.max(0, work.progress));
                    return (
                      <tr key={work.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                        <td className="px-4 py-3">
                          <Link href={`/employee/tasks/${work.code ?? work.id}`} className="group block">
                            <p className="max-w-[240px] truncate font-bold text-fg group-hover:text-accent">{work.title}</p>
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
                const progress = Math.min(100, Math.max(0, work.progress));
                return (
                  <li key={work.id}>
                    <Link href={`/employee/tasks/${work.code ?? work.id}`} className="block p-4 transition-colors hover:bg-surface-2/60">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold text-fg">{work.title}</h2>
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
