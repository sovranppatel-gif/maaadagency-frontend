"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Download, Inbox, PlusCircle, RotateCcw, Search } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { LEAD_QUALITIES, QualityBadge } from "@/components/master-admin/ui/QualityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { ExportLeadsModal } from "@/components/leads/ExportLeadsModal";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/http";
import { getLeadsPage } from "@/lib/api/leads";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate } from "@/lib/format";
import type { Lead, LeadQuality, LeadStatus, Priority } from "@/lib/types";

const pageSize = 12;
const leadStatuses: LeadStatus[] = ["New", "Assigned", "In Progress", "Submitted", "Changes Requested", "Approved", "Completed"];
const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const qualities: (LeadQuality | "UNCLASSIFIED")[] = [...LEAD_QUALITIES, "UNCLASSIFIED"];

export default function EmployeeLeadsPage() {
  const { user, loading: authLoading } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<LeadStatus | "All">("All");
  const [priority, setPriority] = useState<Priority | "All">("All");
  const [quality, setQuality] = useState<LeadQuality | "UNCLASSIFIED" | "All">("All");
  const [createdByMe, setCreatedByMe] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportOpen, setExportOpen] = useState(false);

  useLiveSync(["leads", "follow-ups", "quotations", "works"], () => {
    setRefreshKey((k) => k + 1);
  });

  useEffect(() => {
    if (authLoading || !user?.employeeId) return;
    let active = true;
    getLeadsPage({
      page,
      limit: pageSize,
      search: search.trim(),
      status,
      priority,
      quality,
      createdByMe: createdByMe ? "true" : undefined,
      sort: "-updatedAt",
    })
      .then(({ leads: result, meta }) => {
        if (!active) return;
        setLeads(result);
        setTotalPages(meta.totalPages);
        setError("");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setLeads([]);
        if (reason instanceof ApiError && reason.status === 401) {
          setError("Your session expired. Please sign in again.");
        } else {
          setError(reason instanceof Error ? reason.message : "Could not load your leads.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user?.employeeId, page, search, status, priority, quality, createdByMe, refreshKey]);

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

  if (!authLoading && !user?.employeeId) {
    return (
      <div role="alert" className="rounded-card border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
        No active employee profile is linked to this login account. Contact your Master Admin.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Leads currently assigned to your employee account.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRetry}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4 text-muted" aria-hidden />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => updateFilter(() => setCreatedByMe((current) => !current))}
            aria-pressed={createdByMe}
            className={`inline-flex items-center gap-2 rounded-control border px-3.5 py-2 text-xs font-bold transition-colors ${
              createdByMe ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-fg hover:bg-surface-2"
            }`}
          >
            Created by Me
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
          >
            <Download className="h-4 w-4 text-muted" aria-hidden />
            Export My Leads
          </button>
          <Link
            href="/employee/leads/new"
            className="inline-flex items-center gap-2 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            <PlusCircle className="h-4 w-4" aria-hidden />
            Add New Lead
          </Link>
        </div>
      </section>

      <Card padded={false} className="p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-control border border-border bg-surface-2 px-3 py-2 sm:min-w-56">
            <Search className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(event) => updateFilter(() => setSearch(event.target.value))}
              placeholder="Search leads..."
              aria-label="Search leads"
              className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
            />
          </label>
          <select
            value={status}
            onChange={(event) => updateFilter(() => setStatus(event.target.value as LeadStatus | "All"))}
            aria-label="Filter leads by status"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All statuses</option>
            {leadStatuses.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(event) => updateFilter(() => setPriority(event.target.value as Priority | "All"))}
            aria-label="Filter leads by priority"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All priorities</option>
            {priorities.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            value={quality}
            onChange={(event) => updateFilter(() => setQuality(event.target.value as LeadQuality | "UNCLASSIFIED" | "All"))}
            aria-label="Filter leads by quality"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
          >
            <option value="All">All qualities</option>
            {qualities.map((value) => (
              <option key={value} value={value}>
                {value === "UNCLASSIFIED" ? "Unclassified" : value}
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
                <p className="text-sm font-bold">Could not load your assigned leads</p>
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
        ) : leads.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              icon={Inbox}
              title={search || status !== "All" || priority !== "All" || quality !== "All" ? "No leads match these filters" : "No leads assigned yet"}
              description={search || status !== "All" || priority !== "All" || quality !== "All" ? "Adjust or clear your filter criteria to see more assigned leads." : "Leads assigned to your account will appear here."}
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="whitespace-nowrap px-4 py-3">Client</th>
                    <th className="whitespace-nowrap px-4 py-3">Phone</th>
                    <th className="whitespace-nowrap px-4 py-3">Service</th>
                    <th className="whitespace-nowrap px-4 py-3">Quality</th>
                    <th className="whitespace-nowrap px-4 py-3">Priority</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3">Assigned</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                      <td className="px-4 py-3">
                        <Link href={`/employee/leads/${lead.code ?? lead.id}`} className="group block">
                          <p className="font-bold text-fg group-hover:text-accent">{lead.company || lead.clientName}</p>
                          <p className="font-num text-xs text-muted">{lead.code}{lead.contactPersonName ? ` · ${lead.contactPersonName}` : ""}</p>
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-num text-xs text-muted">{lead.phone}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-fg">{lead.service}</p>
                        <p className="max-w-[220px] truncate text-xs text-muted">{lead.requirement}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3"><QualityBadge quality={lead.quality} /></td>
                      <td className="whitespace-nowrap px-4 py-3"><PriorityBadge priority={lead.priority} /></td>
                      <td className="whitespace-nowrap px-4 py-3"><StatusBadge status={lead.status} /></td>
                      <td className="whitespace-nowrap px-4 py-3 font-num text-xs text-muted tabular-nums">
                        {formatDate(lead.assignedDate || lead.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-border md:hidden">
              {leads.map((lead) => (
                <li key={lead.id}>
                  <Link href={`/employee/leads/${lead.code ?? lead.id}`} className="block p-4 transition-colors hover:bg-surface-2/60">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="truncate text-sm font-bold text-fg">{lead.company || lead.clientName}</h2>
                        <StatusBadge status={lead.status} />
                      </div>
                      <p className="font-num text-xs text-subtle">{lead.code}</p>
                      <p className="text-xs text-muted">{lead.service} · {lead.requirement}</p>
                      <p className="font-num text-xs text-muted">{lead.phone}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <QualityBadge quality={lead.quality} />
                        <PriorityBadge priority={lead.priority} />
                        <span className="text-[11px] text-subtle">Assigned {formatDate(lead.assignedDate || lead.createdAt)}</span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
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

      <ExportLeadsModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        audience="employee"
        initialFilters={{ search: search.trim(), status, priority, quality }}
      />
    </div>
  );
}
