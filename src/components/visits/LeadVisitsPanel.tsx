"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarClock, Loader2, MapPin, Plus, Video } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { getLeadVisits, visitOutcomeLabel, visitTypeLabel } from "@/lib/api/visits";
import { formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type { Employee, LeadVisit } from "@/lib/types";
import { VisitStatusBadge } from "./VisitStatusBadge";
import {
  CancelVisitModal,
  CompleteVisitModal,
  RescheduleVisitModal,
  ScheduleVisitModal,
  VisitDetailModal,
} from "./VisitModals";

export function LeadVisitsPanel({
  leadId,
  defaultContactPerson,
  audience,
  employees = [],
  onVisitsChange,
}: {
  leadId: string;
  defaultContactPerson?: string;
  audience: "admin" | "employee";
  employees?: Employee[];
  onVisitsChange?: (visits: LeadVisit[]) => void;
}) {
  const [visits, setVisits] = useState<LeadVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<LeadVisit | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<LeadVisit | null>(null);
  const [completeTarget, setCompleteTarget] = useState<LeadVisit | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LeadVisit | null>(null);
  const onVisitsChangeRef = useRef(onVisitsChange);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useLiveSync(["visits", "leads"], () => {
    setRefreshKey((k) => k + 1);
  });

  useEffect(() => {
    onVisitsChangeRef.current = onVisitsChange;
  }, [onVisitsChange]);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    getLeadVisits(leadId)
      .then(({ visits: rows }) => {
        if (!active) return;
        setVisits(rows);
        setError("");
        onVisitsChangeRef.current?.(rows);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load customer visits.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId, refreshKey]);

  function onVisitUpdated(message: string) {
    setNotice(message);
    setRefreshKey((k) => k + 1);
  }

  return (
    <div id="visits" className="scroll-mt-20">
      <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-fg">Customer Visits</h2>
          <p className="mt-0.5 text-xs text-muted">
            Independent customer meetings &amp; site visits. Completing or cancelling a visit does not alter Lead Quality or Status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScheduleOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Schedule Visit
        </button>
      </div>

      {notice && (
        <p role="status" className="rounded-control border border-success/30 bg-success-soft p-3 text-xs font-semibold text-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading visits…
        </div>
      ) : visits.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-2/60 px-4 py-5 text-sm text-muted">
          No customer visits scheduled for this lead.
        </p>
      ) : (
        <ul className="space-y-3">
          {visits.map((visit) => {
            const isActive = visit.status === "SCHEDULED" || visit.status === "RESCHEDULED";
            const isUpcoming = isActive && nowMs !== null && new Date(visit.scheduledStart).getTime() >= nowMs - 5 * 60_000;
            return (
              <li
                key={visit.id}
                className={cn(
                  "rounded-control border p-4 transition-colors",
                  isUpcoming
                    ? "border-accent/40 bg-accent-soft/20"
                    : "border-border bg-surface-2/40"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(visit)}
                        className="text-left text-sm font-bold text-fg transition-colors hover:text-accent"
                      >
                        {visit.code ? `${visit.code} · ` : ""}{visit.title}
                      </button>
                      {isUpcoming && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase text-accent">
                          Upcoming
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {visitTypeLabel(visit.visitType)}
                      {visit.assignedEmployee ? ` · ${visit.assignedEmployee.name}` : ""}
                    </p>
                  </div>
                  <VisitStatusBadge status={visit.status} />
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-fg">
                    <CalendarClock className="h-3.5 w-3.5 text-muted" aria-hidden />
                    {formatDateTime(visit.scheduledStart)}
                  </span>
                  <span className="inline-flex items-center gap-1 break-all">
                    {visit.meetingLink ? <Video className="h-3.5 w-3.5 text-info" aria-hidden /> : <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden />}
                    {visit.meetingLink || visit.locationAddress || "—"}
                  </span>
                  {visit.outcome && <span className="font-semibold text-success">Outcome: {visitOutcomeLabel(visit.outcome)}</span>}
                </div>

                {visit.cancellationReason && (
                  <p className="mt-2 text-xs text-danger">Cancelled: {visit.cancellationReason}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTarget(visit)}
                    className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-fg transition-colors hover:bg-surface-2"
                  >
                    View / History
                  </button>
                  {isActive && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRescheduleTarget(visit)}
                        className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-fg transition-colors hover:bg-surface-2"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompleteTarget(visit)}
                        className="rounded-control bg-success px-2.5 py-1.5 text-xs font-semibold text-accent-fg transition-opacity hover:opacity-90"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(visit)}
                        className="rounded-control border border-danger/30 bg-danger-soft px-2.5 py-1.5 text-xs font-semibold text-danger transition-opacity hover:opacity-90"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {scheduleOpen && (
        <ScheduleVisitModal
          open
          onClose={() => setScheduleOpen(false)}
          onSaved={(v) => onVisitUpdated(`Visit ${v.code ?? ""} scheduled.`)}
          fixedLeadId={leadId}
          defaultContactPerson={defaultContactPerson}
          employees={employees}
          allowEmployeeSelect={audience === "admin"}
        />
      )}

      <VisitDetailModal
        visit={detailTarget}
        onClose={() => setDetailTarget(null)}
        onReschedule={(v) => { setDetailTarget(null); setRescheduleTarget(v); }}
        onComplete={(v) => { setDetailTarget(null); setCompleteTarget(v); }}
        onCancel={(v) => { setDetailTarget(null); setCancelTarget(v); }}
      />

      {rescheduleTarget && (
        <RescheduleVisitModal
          visit={rescheduleTarget}
          onClose={() => setRescheduleTarget(null)}
          onSaved={(v) => onVisitUpdated(`Visit ${v.code ?? ""} rescheduled.`)}
        />
      )}

      {completeTarget && (
        <CompleteVisitModal
          visit={completeTarget}
          onClose={() => setCompleteTarget(null)}
          onSaved={(v) => onVisitUpdated(`Visit ${v.code ?? ""} marked done.`)}
        />
      )}

      {cancelTarget && (
        <CancelVisitModal
          visit={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSaved={(v) => onVisitUpdated(`Visit ${v.code ?? ""} cancelled.`)}
        />
      )}
      </Card>
    </div>
  );
}
