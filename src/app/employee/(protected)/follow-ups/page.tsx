"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Clock3, Loader2 } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { Card } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { CALL_RESPONSE_OPTIONS, callResponseLabel, getFollowUpsPage, type CallResponse, type FollowUpBucket, type LeadFollowUp } from "@/lib/api/followUps";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const pageSize = 20;

const buckets: Array<{ value: FollowUpBucket; label: string }> = [
  { value: "All", label: "All scheduled" },
  { value: "upcoming", label: "Upcoming" },
  { value: "today", label: "Due today" },
  { value: "overdue", label: "Overdue" },
];

function FollowUpCard({ followUp, currentTime }: { followUp: LeadFollowUp; currentTime: number | null }) {
  const isOverdue = Boolean(followUp.nextFollowUpAt && currentTime !== null && new Date(followUp.nextFollowUpAt).getTime() < currentTime);
  return (
    <Card padded={false} className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link href={`/employee/leads/${followUp.lead?.code ?? followUp.leadId}`} className="text-sm font-bold text-fg hover:text-accent">
            {followUp.lead?.clientName ?? "Assigned lead"}
          </Link>
          <p className="mt-1 truncate text-xs text-muted">{followUp.lead?.code} · {followUp.lead?.requirement}</p>
        </div>
        <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", isOverdue ? "bg-danger-soft text-danger" : "bg-info-soft text-info")}>
          {isOverdue ? <Clock3 className="h-3 w-3" aria-hidden /> : <CalendarClock className="h-3 w-3" aria-hidden />}
          {isOverdue ? "Overdue" : "Scheduled"}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span className="font-semibold text-fg">Attempt {followUp.attemptNumber}</span>
        <span>{followUp.communicationType}</span>
        {followUp.callResponse && (
          <span className="rounded-full bg-info-soft px-2.5 py-0.5 font-semibold text-info">{callResponseLabel(followUp.callResponse)}</span>
        )}
        {followUp.nextFollowUpAt && <span className="font-num font-semibold text-fg">Due {formatDateTime(followUp.nextFollowUpAt)}</span>}
      </div>
      {followUp.discussionNotes && <p className="mt-3 line-clamp-2 text-sm text-muted">{followUp.discussionNotes}</p>}
      {followUp.lead?.followUpReviewRequired && <p className="mt-3 text-xs font-semibold text-warning">Awaiting Admin review; further attempts are paused.</p>}
    </Card>
  );
}

export default function EmployeeFollowUpsPage() {
  const [followUps, setFollowUps] = useState<LeadFollowUp[]>([]);
  const [bucket, setBucket] = useState<FollowUpBucket>("All");
  const [callResponse, setCallResponse] = useState<CallResponse | "All">("All");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const liveKey = useLiveRefreshKey(["follow-ups", "leads"]);

  useEffect(() => {
    const updateTime = () => setCurrentTime(Date.now());
    updateTime();
    const timer = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    getFollowUpsPage({ page, limit: pageSize, bucket, callResponse })
      .then(({ followUps: result, meta }) => {
        if (!active) return;
        setFollowUps(result);
        setTotalPages(meta.totalPages);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load follow-ups.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, bucket, callResponse, liveKey]);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">The latest scheduled follow-up for each lead currently assigned to you.</p>

      <p className="rounded-card border border-info/25 bg-info-soft p-3 text-xs leading-5 text-info">
        Due notifications are created when this list loads while a follow-up is due. There is no server-side background reminder scheduler.
      </p>

      <Card padded={false} className="p-3 sm:p-4">
        <section className="flex flex-wrap items-center gap-2" aria-label="Follow-up schedule filters">
          {buckets.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setBucket(value);
                setPage(1);
                setLoading(true);
              }}
              aria-pressed={bucket === value}
              className={cn(
                "rounded-control px-3.5 py-2 text-xs font-bold transition-colors",
                bucket === value
                  ? "bg-accent text-accent-fg"
                  : "border border-border bg-surface text-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              {label}
            </button>
          ))}
          <select
            value={callResponse}
            onChange={(event) => {
              setCallResponse(event.target.value as CallResponse | "All");
              setPage(1);
              setLoading(true);
            }}
            aria-label="Filter scheduled follow-ups by call response"
            className="ml-auto rounded-control border border-border bg-surface px-3 py-2 text-xs font-semibold text-fg"
          >
            <option value="All">All call responses</option>
            {CALL_RESPONSE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </section>
      </Card>

      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading follow-ups…
        </div>
      ) : followUps.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No scheduled follow-ups" description="No scheduled follow-ups match the selected filter." />
      ) : (
        <section className="space-y-3">
          {followUps.map((followUp) => (
            <FollowUpCard key={followUp.id} followUp={followUp} currentTime={currentTime} />
          ))}
        </section>
      )}

      {!loading && totalPages > 1 && (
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
    </div>
  );
}
