"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FeedbackSatisfactionPanel } from "@/components/feedback/FeedbackSatisfactionPanel";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { StatCard } from "@/components/master-admin/StatCard";
import { BarChart } from "@/components/master-admin/charts/BarChart";
import { DonutChart } from "@/components/master-admin/charts/DonutChart";
import { LineChart } from "@/components/master-admin/charts/LineChart";
import { getAnalytics, getWhatsAppWeeklyAnalytics, type AnalyticsData, type WeeklyWhatsAppDatum } from "@/lib/api/analytics";
import { getDashboardSummary } from "@/lib/api/analytics";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { Inbox, TrendingUp, Users, Building2 } from "lucide-react";

const sourceColors: Record<string, string> = {
  WhatsApp: "#25D366",
  Website: "var(--accent)",
  Referral: "#7c3aed",
  Manual: "#a1a1aa",
};

const statusColors: Record<string, string> = {
  UNASSIGNED: "#a1a1aa",
  ASSIGNED: "#7c3aed",
  IN_PROGRESS: "#f59e0b",
  SUBMITTED: "#06b6d4",
  CHANGES_REQUESTED: "#fb923c",
  APPROVED: "#10b981",
  COMPLETED: "var(--text)",
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [weekly, setWeekly] = useState<WeeklyWhatsAppDatum[]>([]);
  const [whatsappChats, setWhatsappChats] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const liveKey = useLiveRefreshKey(["analytics", "leads", "works", "quotations", "payments", "feedback", "whatsapp", "clients"]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getAnalytics({ from: from || undefined, to: to || undefined }),
      getWhatsAppWeeklyAnalytics(),
      getDashboardSummary(),
    ])
      .then(([analytics, whatsapp, dashboard]) => {
        if (!active) return;
        setData(analytics);
        setWeekly(whatsapp);
        setWhatsappChats(dashboard.whatsappChats);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load analytics.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [from, to, liveKey]);

  const leadsByService = data?.leadsByService ?? [];
  const leadsBySource = (data?.leadsBySource ?? []).map((d) => ({ ...d, color: sourceColors[d.label] || "#999" }));
  const workByStatus = (data?.workByStatus ?? []).map((d) => ({
    label: d.label.replace("_", " "),
    value: d.value,
    color: statusColors[d.label] || "#999",
  }));
  const employeePerformance = data?.employeePerformance ?? [];
  const monthlyLeads = data?.monthlyLeads ?? [];
  const monthlyCompleted = data?.monthlyCompleted ?? [];
  const totals = data?.totals;
  const financial = data?.financial;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <Card className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-sm font-bold">Analytics period</h2><p className="mt-1 text-xs text-muted">Operational trends are filtered by creation/completion date; balances are current snapshots.</p></div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-muted">From<input type="date" value={from} onChange={(event) => { setLoading(true); setFrom(event.target.value); }} className="mt-1 block rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">To<input type="date" value={to} onChange={(event) => { setLoading(true); setTo(event.target.value); }} className="mt-1 block rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg" /></label>
          <Link href="/master-admin/reports" className="rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2">Reports center</Link>
        </div>
      </Card>
      {loading && !data && <p className="text-sm text-muted">Loading analytics…</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Inbox} label="Total Leads" value={totals?.totalLeads ?? 0} tone="red" index={0} />
        <StatCard icon={TrendingUp} label="Conversion Rate" value={totals ? `${totals.conversionRate}%` : "—"} index={1} />
        <StatCard icon={Users} label="Avg. Completion Time" value={totals ? `${totals.avgCompletionDays} days` : "—"} index={2} />
        <StatCard icon={Building2} label="Total Clients" value={totals?.totalClients ?? 0} index={3} />
      </div>

      <Card>
        <CardHeader title="Financial performance" subtitle={`${financial?.periodFrom || "Beginning"} to ${financial?.periodTo || "Today"} · paise-based verified transactions`} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold">{formatINR(financial?.invoicedValueInRangePaise || 0)}</p><p className="mt-1 text-xs text-muted">Invoices issued in period ({financial?.invoicesIssuedInRange || 0})</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold text-success">{formatINR(financial?.netCollectionsInRangePaise || 0)}</p><p className="mt-1 text-xs text-muted">Net verified collections in period</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold">{formatINR(financial?.currentInvoiceOutstandingPaise || 0)}</p><p className="mt-1 text-xs text-muted">Current issued-invoice outstanding</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold text-danger">{formatINR(financial?.overdueScheduledPaise || 0)}</p><p className="mt-1 text-xs text-muted">Overdue scheduled dues</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold text-warning">{formatINR(financial?.pendingVerificationPaise || 0)}</p><p className="mt-1 text-xs text-muted">Pending verification (not received)</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold">{formatINR(financial?.quotationPipelinePaise || 0)}</p><p className="mt-1 text-xs text-muted">Quotation pipeline</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold">{formatINR(financial?.acceptedQuotationValuePaise || 0)}</p><p className="mt-1 text-xs text-muted">Accepted quotation value</p></div>
          <div className="rounded-control bg-surface-2 p-4"><p className="text-lg font-bold">{financial?.duePromiseCount || 0} · {formatINR(financial?.duePromiseAmountPaise || 0)}</p><p className="mt-1 text-xs text-muted">Promise follow-ups in period (not collections)</p></div>
        </div>
        {!financial?.profitabilityAvailable && <p className="mt-3 text-xs text-muted">Profitability is not calculated because project cost data is not available in the CRM.</p>}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Leads by Service" subtitle="Which services generate the most enquiries" />
          <BarChart data={leadsByService} />
        </Card>
        <Card>
          <CardHeader title="Leads by Source" subtitle="Where your leads are coming from" />
          <DonutChart data={leadsBySource} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Work Status Breakdown" subtitle="Current state of all work items" />
          <DonutChart data={workByStatus} />
        </Card>
        <Card>
          <CardHeader title="Employee Performance" subtitle="Completed work items per employee" />
          <BarChart data={employeePerformance} color="var(--accent)" />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Monthly Leads" />
          <LineChart data={monthlyLeads} />
        </Card>
        <Card>
          <CardHeader title="Monthly Completed Work" />
          <LineChart data={monthlyCompleted} color="#10b981" />
        </Card>
        <Card>
          <CardHeader title="WhatsApp Conversations" subtitle="This week" />
          <LineChart data={weekly} color="#25D366" />
          <p className="mt-2 text-xs text-muted">{whatsappChats} active conversations total</p>
        </Card>
      </div>

      {data?.customerRejections && (
        <Card>
          <CardHeader
            title="Customer Rejection & Lost Deal Insights"
            subtitle="Quotation rejections counted per unique rejected version (revisions do not inflate totals); permanently closed-lost leads tracked separately."
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-control bg-surface-2 p-3.5">
              <p className="text-lg font-bold text-fg">{data.customerRejections.totalRejectedQuotations}</p>
              <p className="mt-0.5 text-xs text-muted">Rejected Quotations</p>
            </div>
            <div className="rounded-control bg-surface-2 p-3.5">
              <p className="text-lg font-bold text-fg">{data.customerRejections.totalRejectedVersions}</p>
              <p className="mt-0.5 text-xs text-muted">Rejected Versions</p>
            </div>
            <div className="rounded-control bg-surface-2 p-3.5">
              <p className="text-lg font-bold text-danger">{data.customerRejections.totalLostLeads}</p>
              <p className="mt-0.5 text-xs text-muted">Permanently Closed-Lost Leads</p>
            </div>
            <div className="rounded-control bg-surface-2 p-3.5">
              <p className="text-lg font-bold text-warning">{data.customerRejections.notRecordedCount}</p>
              <p className="mt-0.5 text-xs text-muted">Historical Reasons Not Recorded</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
                Reason Distribution
              </p>
              <BarChart
                data={data.customerRejections.reasonDistribution.map((item) => ({
                  label: item.label,
                  value: item.count,
                }))}
                color="#ef4444"
              />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
                Monthly Rejected Quotations Trend
              </p>
              <LineChart
                data={data.customerRejections.monthlyTrend.map((point) => ({
                  label: point.label,
                  value: point.rejectedQuotations,
                }))}
                color="#ef4444"
              />
            </div>
          </div>
        </Card>
      )}

      <FeedbackSatisfactionPanel />
    </div>
  );
}

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
