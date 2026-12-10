"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, Clock3, Download, Loader2, MessageSquare, ShieldAlert, Users } from "lucide-react";
import Link from "next/link";
import { CALL_RESPONSE_OPTIONS, getFollowUpReport, getFollowUpsPage, type FollowUpReport, type LeadFollowUp } from "@/lib/api/followUps";
import { ExportLeadsModal } from "@/components/leads/ExportLeadsModal";
import { useDirectory } from "@/lib/directory";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { useToast } from "@/components/master-admin/ui/ToastProvider";

function ReportMetric({ label, value, icon: Icon, tone = "neutral" }: {
  label: string;
  value: number;
  icon: typeof Users;
  tone?: "neutral" | "red" | "amber";
}) {
  const iconTone = tone === "red" ? "bg-danger-soft text-danger" : tone === "amber" ? "bg-warning-soft text-warning" : "bg-surface-2 text-muted";
  return (
    <article className="rounded-card border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted">{label}</p>
          <p className="mt-2 font-num text-3xl font-extrabold text-fg tabular-nums">{value}</p>
        </div>
        <span className={`flex h-10 w-10 items-center justify-center rounded-control ${iconTone}`}><Icon className="h-5 w-5" /></span>
      </div>
    </article>
  );
}

function MasterAdminFollowUpsPageContent() {
  const searchParams = useSearchParams();
  const overdueFilter = searchParams.get("bucket") === "overdue";
  const { employees } = useDirectory();
  const { push } = useToast();
  const [report, setReport] = useState<FollowUpReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [overdueItems, setOverdueItems] = useState<LeadFollowUp[]>([]);
  const liveKey = useLiveRefreshKey(["follow-ups", "leads"]);

  useEffect(() => {
    if (!overdueFilter) return;
    getFollowUpsPage({ bucket: "overdue", page: 1, limit: 10 })
      .then((result) => setOverdueItems(result.followUps))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load overdue follow-ups."));
  }, [overdueFilter, liveKey]);

  useEffect(() => {
    let active = true;
    getFollowUpReport()
      .then((result) => {
        if (!active) return;
        setReport(result);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load the follow-up report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [liveKey]);

  if (loading) return <div className="flex items-center justify-center gap-2 py-24 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading follow-up report…</div>;
  if (error || !report) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error || "Report unavailable."}</p>;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Sales follow-up activity is tracked separately from work and review statuses.</p>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
        >
          <Download className="h-4 w-4 text-muted" />
          Export Follow-up Leads
        </button>
      </section>

      {overdueFilter && (
        <section className="rounded-card border border-danger/25 bg-surface p-4">
          <h2 className="text-sm font-bold text-fg">Overdue follow-ups</h2>
          <p className="mt-1 text-xs text-muted">Latest overdue follow-up records from the existing follow-up queue.</p>
          {overdueItems.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No overdue follow-ups found.</p>
          ) : (
            <div className="mt-3 divide-y divide-border">
              {overdueItems.map((item) => (
                <Link key={item.id} href={`/master-admin/leads/${item.leadId}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:text-accent">
                  <span>
                    <span className="block text-sm font-semibold">{item.lead?.clientName || "Lead"}</span>
                    <span className="block text-xs text-muted">{item.lead?.requirement || "Requirement not available"}</span>
                  </span>
                  <span className="text-xs text-danger">{item.nextFollowUpAt ? new Date(item.nextFollowUpAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "Date unavailable"}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ReportMetric label="Leads never contacted" value={report.leadsNeverContacted} icon={Users} />
        <ReportMetric label="Due today" value={report.dueToday} icon={CalendarClock} tone="amber" />
        <ReportMetric label="Overdue follow-ups" value={report.overdue} icon={Clock3} tone="red" />
        <ReportMetric label="Four attempts completed" value={report.fourAttemptsCompleted} icon={MessageSquare} />
        <ReportMetric label="Awaiting review" value={report.reviewRequired} icon={ShieldAlert} tone="amber" />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-black/6 bg-white shadow-sm">
          <div className="border-b border-black/5 px-4 py-4 sm:px-5">
            <h2 className="text-sm font-bold text-neutral-900">Employee-wise follow-ups</h2>
            <p className="mt-1 text-xs text-neutral-500">Total submitted records per employee.</p>
          </div>
          {!report.employeeWise.length ? (
            <p className="px-4 py-10 text-center text-sm text-neutral-500">No follow-ups recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-sm">
                <thead className="bg-neutral-50 text-[11px] uppercase tracking-wide text-neutral-400">
                  <tr><th className="px-4 py-3 font-semibold">Employee</th><th className="px-4 py-3 font-semibold">Employee ID</th><th className="px-4 py-3 text-right font-semibold">Follow-ups</th></tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {report.employeeWise.map((row) => (
                    <tr key={row.employeeId}>
                      <td className="px-4 py-3 font-semibold text-neutral-800">{row.name || "Employee record unavailable"}</td>
                      <td className="px-4 py-3 text-xs text-neutral-500">{row.code || "—"}</td>
                      <td className="px-4 py-3 text-right font-bold text-neutral-900">{row.followUps}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-black/6 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-bold text-neutral-900">Latest customer interest</h2>
          <p className="mt-1 text-xs text-neutral-500">Based on each lead’s most recent recorded follow-up.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(["Interested", "Not Interested", "Neutral", "Unsure"] as const).map((level) => (
              <div key={level} className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-neutral-500">{level}</p>
                <p className="mt-1 text-xl font-extrabold text-neutral-900">{report.interest[level] ?? 0}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {report.callResponses && (
        <section className="rounded-2xl border border-black/6 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-bold text-neutral-900">Call response breakdown</h2>
          <p className="mt-1 text-xs text-neutral-500">All recorded call response categories across follow-up attempts.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CALL_RESPONSE_OPTIONS.map((option) => (
              <div key={option.value} className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-neutral-500">{option.label}</p>
                <p className="mt-1 text-xl font-extrabold text-neutral-900">{report.callResponses?.[option.value] ?? 0}</p>
              </div>
            ))}
            {(report.callResponses.LEGACY_UNSPECIFIED ?? 0) > 0 && (
              <div className="rounded-xl bg-neutral-50 p-3">
                <p className="text-xs text-neutral-500">Legacy / Unspecified</p>
                <p className="mt-1 text-xl font-extrabold text-neutral-900">{report.callResponses.LEGACY_UNSPECIFIED}</p>
              </div>
            )}
          </div>
        </section>
      )}
      <ExportLeadsModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        audience="admin"
        defaultIncludeFollowUps={true}
        defaultIncludeVisits={false}
        employees={employees}
        onSuccess={(msg) => push({ kind: "success", title: msg })}
        onError={(msg) => push({ kind: "error", title: msg })}
      />
    </div>
  );
}

export default function MasterAdminFollowUpsPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading follow-ups…</div>}>
      <MasterAdminFollowUpsPageContent />
    </Suspense>
  );
}
