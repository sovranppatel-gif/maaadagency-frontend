"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search, Layers, UserX, UserCheck, Activity, Send, RefreshCcw, CheckCircle2 } from "lucide-react";
import { WorkTable } from "@/components/master-admin/WorkTable";
import { AssignmentModal } from "@/components/master-admin/AssignmentModal";
import { CreateWorkModal } from "@/components/master-admin/CreateWorkModal";
import { Card } from "@/components/master-admin/ui/Card";
import { Pagination } from "@/components/master-admin/ui/Pagination";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { getWorksPage, getWorkStats, type WorkStats, assignWork, createWork, markCompleted, type WorkFilters } from "@/lib/api/works";
import { useDirectory } from "@/lib/directory";
import { useLiveRefreshKey } from "@/lib/live-sync";
import type { Work, WorkStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const statusTabs: { label: string; value: WorkStatus | "All"; icon: typeof Layers }[] = [
  { label: "All Work", value: "All", icon: Layers },
  { label: "Unassigned", value: "UNASSIGNED", icon: UserX },
  { label: "Assigned", value: "ASSIGNED", icon: UserCheck },
  { label: "In Progress", value: "IN_PROGRESS", icon: Activity },
  { label: "Submitted", value: "SUBMITTED", icon: Send },
  { label: "Changes Requested", value: "CHANGES_REQUESTED", icon: RefreshCcw },
  { label: "Completed", value: "COMPLETED", icon: CheckCircle2 },
];

function WorkPageInner() {
  const searchParams = useSearchParams();
  const [works, setWorks] = useState<Work[]>([]);
  const [loading, setLoading] = useState(true);
  const [page,setPage] = useState(1);
  const [totalPages,setTotalPages] = useState(1);
  const [totalItems,setTotalItems] = useState(0);
  const [stats,setStats] = useState<WorkStats | null>(null);
  const pageSize = 8;
  const [search, setSearch] = useState("");
  const [workflowType, setWorkflowType] = useState<WorkFilters["workflowType"]>("All");
  const [executionFilter, setExecutionFilter] = useState(searchParams.get("executionFilter") || "");
  const [status, setStatus] = useState<WorkStatus | "All">((searchParams.get("status") as WorkStatus) || "All");
  const [overdueOnly] = useState<"true" | "">(searchParams.get("overdueOnly") === "true" ? "true" : "");
  const [deadlineExtensionStatus] = useState<"PENDING" | "">(
    searchParams.get("deadlineExtensionStatus") === "PENDING" ? "PENDING" : ""
  );
  const [blockerStatus] = useState<"ACTIVE" | "">(
    searchParams.get("blockerStatus") === "ACTIVE" ? "ACTIVE" : ""
  );
  const [assignTarget, setAssignTarget] = useState<Work | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const { push } = useToast();
  const { employeeById } = useDirectory();
  const liveKey = useLiveRefreshKey(["works", "quotations", "deliveries", "payments", "employees"]);

  const filters: WorkFilters = useMemo(
    () => ({ page, limit: pageSize, search, status, workflowType, executionFilter: executionFilter || undefined, overdueOnly: overdueOnly || undefined, deadlineExtensionStatus: deadlineExtensionStatus || undefined, blockerStatus: blockerStatus || undefined }),
    [page, search, status, workflowType, executionFilter, overdueOnly, deadlineExtensionStatus, blockerStatus]
  );

  useEffect(() => {
    let active = true;
    Promise.all([getWorksPage(filters),getWorkStats()])
      .then(([data, counts]) => {
        if (active) {setWorks(data.works); setTotalPages(data.meta.totalPages); setTotalItems(data.meta.total); setStats(counts);}
      })
      .catch((error) => {
        if (active) push({ kind: "error", title: "Could not load work items", description: error instanceof Error ? error.message : "Please try again." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, push, liveKey]);


  async function refreshAll() {
    const [data,counts] = await Promise.all([getWorksPage(filters),getWorkStats()]);
    setWorks(data.works); setTotalPages(data.meta.totalPages); setTotalItems(data.meta.total); setStats(counts);
  }

  async function handleAssign(employeeId: string) {
    if (!assignTarget) return;
    await assignWork(assignTarget.id, employeeId);
    await refreshAll();
    const emp = employeeById(employeeId);
    push({ kind: "success", title: "Work assigned", description: `${assignTarget.title} assigned to ${emp?.name}.` });
  }

  async function handleComplete(work: Work) {
    await markCompleted(work.id);
    await refreshAll();
    push({ kind: "success", title: "Marked completed", description: `${work.title} has been marked as completed.` });
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {statusTabs.map((tab) => {
          const count = tab.value === "All" ? stats?.total ?? 0 : stats?.[tab.value] ?? 0;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {setPage(1); setStatus(tab.value);}}
              className={cn(
                "flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-colors",
                status === tab.value ? "border-brand-red bg-red-50/50" : "border-black/6 bg-white hover:bg-neutral-50"
              )}
            >
              <tab.icon className={cn("h-4 w-4", status === tab.value ? "text-brand-red" : "text-neutral-400")} />
              <span className="text-xl font-extrabold text-neutral-900">{count}</span>
              <span className="text-[11px] font-semibold leading-tight text-neutral-500">{tab.label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="text-xs">Workflow<select aria-label="Workflow filter" value={workflowType} onChange={(event) => {setPage(1);setWorkflowType(event.target.value as WorkFilters["workflowType"]);}} className="ml-2 rounded-lg border border-border bg-surface p-2">{["All", "GENERAL", "PRINTING", "DISPLAY", "PRINTING_AND_DISPLAY"].map((value) => <option key={value} value={value}>{value === "All" ? "All Work" : value.replaceAll("_", " ")}</option>)}</select></label>
        <label className="text-xs">Execution status<select aria-label="Execution status filter" value={executionFilter} onChange={(event) => {setPage(1);setExecutionFilter(event.target.value);}} className="ml-2 rounded-lg border border-border bg-surface p-2"><option value="">All execution statuses</option>{["PRINTING_PENDING", "PRINTING_IN_PROGRESS", "QUALITY_CHECK_PENDING", "INSTALLATION_PENDING", "INSTALLATION_IN_PROGRESS", "DISPLAY_LIVE", "CAMPAIGN_EXPIRING_SOON", "CAMPAIGN_COMPLETED", "READY_FOR_DELIVERY"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
      </div>
      {(deadlineExtensionStatus || blockerStatus) && (
        <p className="rounded-xl border border-accent/20 bg-accent-soft px-4 py-2 text-sm text-accent">
          Dashboard filter: {deadlineExtensionStatus ? "Pending deadline extensions" : "Active work blockers"}
        </p>
      )}

      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl bg-neutral-100 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-neutral-400" />
            <input
              value={search}
              onChange={(e) => {setPage(1);setSearch(e.target.value);}}
              placeholder="Search work by title, client, ID..."
              className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
            />
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="ml-auto flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02]"
          >
            <Plus className="h-4 w-4" />
            Create Work
          </button>
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="py-20 text-center text-sm text-neutral-400">Loading work…</div>
        ) : works.length === 0 ? (
          <EmptyState icon={Layers} title="No work items found" description="Try a different filter or create a new work item." />
        ) : (
          <>
            <WorkTable works={works} onAssign={setAssignTarget} onComplete={handleComplete} />
            <div className="pt-4">
              <Pagination page={page} totalPages={totalPages} onChange={setPage} totalItems={totalItems} pageSize={pageSize} />
            </div>
          </>
        )}
      </Card>

      <AssignmentModal
        open={!!assignTarget}
        onClose={() => setAssignTarget(null)}
        title={assignTarget?.employeeId ? "Reassign Work" : "Assign Work"}
        description={assignTarget ? `Assign "${assignTarget.title}" to an employee.` : undefined}
        onAssign={handleAssign}
      />
      <CreateWorkModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async (data) => {
          await createWork(data);
          await refreshAll();
          push({ kind: "success", title: "Work created", description: `"${data.title}" has been created.` });
        }}
      />
    </div>
  );
}

export default function WorkPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-neutral-400">Loading…</div>}>
      <WorkPageInner />
    </Suspense>
  );
}
