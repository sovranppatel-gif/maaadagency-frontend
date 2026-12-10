"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, CalendarClock, CheckCircle2, Clock3, LayoutList, Loader2, MapPin, Plus, Search, Video } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { StatCard } from "@/components/master-admin/StatCard";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { VisitStatusBadge } from "@/components/visits/VisitStatusBadge";
import { VisitCalendar } from "@/components/visits/VisitCalendar";
import {
  CancelVisitModal,
  CompleteVisitModal,
  RescheduleVisitModal,
  ScheduleVisitModal,
  VisitDetailModal,
} from "@/components/visits/VisitModals";
import {
  getVisitsPage,
  getVisitStats,
  visitOutcomeLabel,
  visitTypeLabel,
  type VisitBucket,
  type VisitStats,
} from "@/lib/api/visits";
import { getLeads } from "@/lib/api/leads";
import { useLiveSync } from "@/lib/live-sync";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lead, LeadVisit } from "@/lib/types";

const pageSize = 15;

const buckets: Array<{ value: VisitBucket; label: string }> = [
  { value: "All", label: "All" },
  { value: "today", label: "Today's" },
  { value: "upcoming", label: "Upcoming" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
];

export default function EmployeeVisitsPage() {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [visits, setVisits] = useState<LeadVisit[]>([]);
  const [stats, setStats] = useState<VisitStats | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [bucket, setBucket] = useState<VisitBucket>("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);

  useLiveSync(["visits", "leads"], () => {
    setVersion((v) => v + 1);
  });

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<LeadVisit | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<LeadVisit | null>(null);
  const [completeTarget, setCompleteTarget] = useState<LeadVisit | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LeadVisit | null>(null);

  const filters = useMemo(() => ({ bucket, search: search.trim() }), [bucket, search]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getVisitsPage({ ...filters, page: view === "calendar" ? 1 : page, limit: view === "calendar" ? 100 : pageSize }),
      getVisitStats(),
    ])
      .then(([pageRes, statsRes]) => {
        if (!active) return;
        setVisits(pageRes.visits);
        setTotalPages(pageRes.meta.totalPages);
        setStats(statsRes);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your visits.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page, view, version]);

  useEffect(() => {
    if (scheduleOpen && leads.length === 0) {
      getLeads().then(setLeads).catch(() => null);
    }
  }, [scheduleOpen, leads.length]);

  function reload(message: string) {
    setNotice(message);
    setVersion((v) => v + 1);
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Customer meetings and site visits for your assigned leads (IST).</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-border bg-surface p-1">
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-bold transition-colors",
                view === "list" ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
              )}
            >
              <LayoutList className="h-3.5 w-3.5" aria-hidden /> List
            </button>
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-bold transition-colors",
                view === "calendar" ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
              )}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden /> Calendar
            </button>
          </div>
          <button
            type="button"
            onClick={() => setScheduleOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" aria-hidden /> Schedule Visit
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Calendar} label="Today's Visits" value={stats?.today ?? 0} tone="red" index={0} />
        <StatCard icon={CalendarClock} label="Upcoming" value={stats?.upcoming ?? 0} tone="info" index={1} />
        <StatCard icon={Clock3} label="Overdue" value={stats?.overdue ?? 0} tone="warning" index={2} />
        <StatCard icon={CheckCircle2} label="Completed" value={stats?.completed ?? 0} tone="success" index={3} />
      </section>

      <Card padded={false} className="p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-control border border-border bg-surface-2 px-3 py-2 sm:min-w-52">
            <Search className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search customer, visit ref, location..."
              aria-label="Search visits"
              className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {buckets.map((b) => (
              <button
                key={b.value}
                type="button"
                onClick={() => {
                  setBucket(b.value);
                  setPage(1);
                  setLoading(true);
                }}
                className={cn(
                  "rounded-control px-3 py-1.5 text-xs font-bold transition-colors",
                  bucket === b.value
                    ? "bg-accent text-accent-fg"
                    : "border border-border bg-surface text-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {notice && (
        <p role="status" className="rounded-card border border-success/30 bg-success-soft p-3 text-xs font-semibold text-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading visits…
        </div>
      ) : view === "calendar" ? (
        <Card>
          <VisitCalendar visits={visits} onSelectVisit={setDetailTarget} />
        </Card>
      ) : visits.length === 0 ? (
        <EmptyState icon={MapPin} title="No visits found" description="No customer visits match this view yet." />
      ) : (
        <section className="space-y-3">
          {visits.map((visit) => {
            const active = visit.status === "SCHEDULED" || visit.status === "RESCHEDULED";
            return (
              <Card key={visit.id} padded={false} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-fg">
                      {visit.code ? `${visit.code} · ` : ""}
                      {visit.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {visitTypeLabel(visit.visitType)}
                      {visit.lead && (
                        <>
                          {" · "}
                          <Link href={`/employee/leads/${visit.lead.code ?? visit.lead.id}`} className="font-semibold text-accent hover:underline">
                            {visit.lead.clientName} ({visit.lead.code ?? ""})
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <VisitStatusBadge status={visit.status} />
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-num font-semibold text-fg">
                    <CalendarClock className="h-3.5 w-3.5 text-subtle" aria-hidden />
                    {formatDateTime(visit.scheduledStart)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {visit.meetingLink ? (
                      <Video className="h-3.5 w-3.5 text-info" aria-hidden />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 text-subtle" aria-hidden />
                    )}
                    {visit.meetingLink || visit.locationAddress || "—"}
                  </span>
                  {visit.outcome && <span className="font-semibold text-success">Outcome: {visitOutcomeLabel(visit.outcome)}</span>}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTarget(visit)}
                    className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
                  >
                    Open Visit
                  </button>
                  {visit.lead && (
                    <Link
                      href={`/employee/leads/${visit.lead.code ?? visit.lead.id}`}
                      className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
                    >
                      Open Lead
                    </Link>
                  )}
                  {active && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRescheduleTarget(visit)}
                        className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompleteTarget(visit)}
                        className="rounded-control bg-success px-3 py-1.5 text-xs font-bold text-accent-fg transition-opacity hover:opacity-90"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(visit)}
                        className="rounded-control border border-danger/30 bg-danger-soft px-3 py-1.5 text-xs font-bold text-danger transition-opacity hover:opacity-90"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {!loading && view === "list" && totalPages > 1 && (
        <Card padded={false} className="overflow-hidden">
          <EmployeePagination
            page={page}
            totalPages={totalPages}
            onChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </Card>
      )}

      {scheduleOpen && (
        <ScheduleVisitModal
          open
          onClose={() => setScheduleOpen(false)}
          onSaved={(v) => reload(`Visit ${v.code ?? ""} scheduled.`)}
          leads={leads}
        />
      )}

      <VisitDetailModal
        visit={detailTarget}
        onClose={() => setDetailTarget(null)}
        onReschedule={(v) => {
          setDetailTarget(null);
          setRescheduleTarget(v);
        }}
        onComplete={(v) => {
          setDetailTarget(null);
          setCompleteTarget(v);
        }}
        onCancel={(v) => {
          setDetailTarget(null);
          setCancelTarget(v);
        }}
      />

      {rescheduleTarget && (
        <RescheduleVisitModal
          visit={rescheduleTarget}
          onClose={() => setRescheduleTarget(null)}
          onSaved={(v) => reload(`Visit ${v.code ?? ""} rescheduled.`)}
        />
      )}

      {completeTarget && (
        <CompleteVisitModal
          visit={completeTarget}
          onClose={() => setCompleteTarget(null)}
          onSaved={(v) => reload(`Visit ${v.code ?? ""} marked done.`)}
        />
      )}

      {cancelTarget && (
        <CancelVisitModal
          visit={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSaved={(v) => reload(`Visit ${v.code ?? ""} cancelled.`)}
        />
      )}
    </div>
  );
}
