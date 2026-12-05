"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Activity,
  Banknote,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  FileSpreadsheet,
  FileText,
  Flame,
  Inbox,
  MapPin,
  Plus,
  ReceiptText,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { StatCard } from "@/components/master-admin/StatCard";
import { WorkflowPanel } from "@/components/master-admin/WorkflowPanel";
import { WhatsAppOverviewCard } from "@/components/master-admin/WhatsAppOverviewCard";
import { LeadTable } from "@/components/master-admin/LeadTable";
import { BarChart } from "@/components/master-admin/charts/BarChart";
import { DonutChart } from "@/components/master-admin/charts/DonutChart";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { LEAD_QUALITIES, QualityBadge } from "@/components/master-admin/ui/QualityBadge";
import { useAuth } from "@/lib/auth-context";
import { getLeads, getLeadStats, type LeadStats } from "@/lib/api/leads";
import { getDashboardSummary, type DashboardSummary } from "@/lib/api/analytics";
import { getWhatsAppStatus } from "@/lib/api/whatsapp";
import { getFollowUpReport, type FollowUpReport } from "@/lib/api/followUps";
import { getVisitStats, type VisitStats } from "@/lib/api/visits";
import type { Lead, LeadQuality } from "@/lib/types";
import { formatPaise } from "@/lib/api/quotations";

const qualityBarColors: Record<LeadQuality | "UNCLASSIFIED", string> = {
  HOT: "bg-danger",
  WARM: "bg-warning",
  COLD: "bg-info",
  TRY: "bg-accent",
  WASTE: "bg-neutral-400",
  UNCLASSIFIED: "bg-border-strong",
};

type DashboardRange = { from: string; to: string };
type DashboardPeriod = "thisMonth" | "lastMonth" | "last6Months" | "thisYear" | "custom";

function dashboardRange(period: Exclude<DashboardPeriod, "custom">, now = new Date()): DashboardRange {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const dateString = (date: Date) => date.toISOString().slice(0, 10);
  const today = dateString(new Date(Date.UTC(year, month - 1, day)));
  if (period === "lastMonth") {
    return {
      from: dateString(new Date(Date.UTC(year, month - 2, 1))),
      to: dateString(new Date(Date.UTC(year, month - 1, 0))),
    };
  }
  if (period === "last6Months") {
    return { from: dateString(new Date(Date.UTC(year, month - 6, 1))), to: today };
  }
  if (period === "thisYear") return { from: `${year}-01-01`, to: today };
  return { from: `${year}-${String(month).padStart(2, "0")}-01`, to: today };
}

function amountLabel(paise: number | undefined) {
  const amount = paise ?? 0;
  return amount < 0 ? `-${formatPaise(Math.abs(amount))}` : formatPaise(amount);
}

function shortDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [period, setPeriod] = useState<DashboardPeriod>("thisMonth");
  const [financialRange, setFinancialRange] = useState<DashboardRange>(() => dashboardRange("thisMonth"));
  const [leadStats, setLeadStats] = useState<LeadStats | null>(null);
  const [visitStats, setVisitStats] = useState<VisitStats | null>(null);
  const [connected, setConnected] = useState(false);
  const [followUpReport, setFollowUpReport] = useState<FollowUpReport | null>(null);
  const [followUpError, setFollowUpError] = useState("");

  useEffect(() => {
    getLeads()
      .then((data) => {
        setLeads(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
    getLeadStats().then(setLeadStats).catch(() => setLeadStats(null));
    getVisitStats().then(setVisitStats).catch(() => setVisitStats(null));
    getWhatsAppStatus()
      .then((s) => setConnected(s.connected))
      .catch(() => setConnected(false));
    getFollowUpReport()
      .then(setFollowUpReport)
      .catch((reason: unknown) =>
        setFollowUpError(reason instanceof Error ? reason.message : "Could not load follow-up overview.")
      );
  }, []);

  useEffect(() => {
    let active = true;
    getDashboardSummary(financialRange)
      .then((data) => {
        if (active) {
          setSummary(data);
          setSummaryError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setSummary(null);
          setSummaryError(reason instanceof Error ? reason.message : "Could not load dashboard metrics.");
        }
      });
    return () => {
      active = false;
    };
  }, [financialRange]);

  const newLeads = summary?.newLeads ?? leads.filter((l) => l.status === "New").length;
  const totalLeadsCount = summary?.totalLeads ?? leadStats?.total ?? leads.length;

  const qualityTotal = leadStats ? Math.max(1, leadStats.total) : 1;
  const workStatusChart = useMemo(
    () => (summary?.business?.workStatusCounts ?? []).map((item) => ({
      ...item,
      color: item.label === "COMPLETED" ? "var(--success)" :
        ["SUBMITTED", "CHANGES_REQUESTED"].includes(item.label) ? "var(--warning)" :
          item.label === "IN_PROGRESS" ? "var(--accent)" : "var(--info)",
    })),
    [summary]
  );
  const quotationStatusChart = useMemo(
    () => (summary?.business?.quotationStatusCounts ?? []).map((item) => ({
      ...item,
      color: item.label === "ACCEPTED" ? "var(--success)" :
        item.label === "PENDING_APPROVAL" ? "var(--warning)" :
          item.label === "REJECTED" || item.label === "EXPIRED" ? "var(--danger)" : "var(--accent)",
    })),
    [summary]
  );
  const qualityBuckets: Array<{ key: LeadQuality | "UNCLASSIFIED"; label: string; count: number }> = [
    ...LEAD_QUALITIES.map((q) => ({ key: q, label: q, count: leadStats?.byQuality?.[q] ?? 0 })),
    { key: "UNCLASSIFIED" as const, label: "Unclassified", count: leadStats?.byQuality?.UNCLASSIFIED ?? 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Command Header with Quick Actions */}
      <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-control bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                {user?.role === "MASTER_ADMIN" ? "Master Admin" : "Admin"} Overview
              </span>
              <span className="text-xs text-muted">Live Agency Operations &amp; Pipeline</span>
            </div>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
              Welcome back{user?.name ? `, ${user.name}` : ""}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              A live overview of agency operations, client finances, collections, and delivery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/master-admin/leads"
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Manage Leads
            </Link>
            <Link
              href="/master-admin/quotations/new"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <FileText className="h-3.5 w-3.5 text-muted" aria-hidden />
              New Quote
            </Link>
            <Link
              href="/master-admin/work"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <Plus className="h-3.5 w-3.5 text-muted" aria-hidden />
              Create Work
            </Link>
            <Link
              href="/master-admin/payments"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <Banknote className="h-3.5 w-3.5 text-muted" aria-hidden />
              Record Payment
            </Link>
            <Link
              href="/master-admin/work"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
              title="Select a work item, then create its invoice from the existing billing workflow."
            >
              <ReceiptText className="h-3.5 w-3.5 text-muted" aria-hidden />
              Create Invoice
            </Link>
            <Link
              href="/master-admin/visits"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden />
              Visits
            </Link>
            {user?.role !== "EMPLOYEE" && (
              <Link
                href="/master-admin/leads/import-export"
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-accent" aria-hidden />
                Excel Import / Export
              </Link>
            )}
            {summaryError && user?.role !== "MASTER_ADMIN" && (
              <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
                Dashboard metrics unavailable: {summaryError}
              </p>
            )}
          </div>
        </div>
      </section>

      {user?.role === "MASTER_ADMIN" && (
        <section className="space-y-4">
          {summaryError && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">Dashboard financial data unavailable: {summaryError}</p>}
          <Card>
            <CardHeader
              title="Financial Overview"
              subtitle="Verified collections exclude pending and rejected payments; balances remain current regardless of chart period."
              action={
                <select
                  aria-label="Financial chart period"
                  value={period}
                  onChange={(event) => {
                    const value = event.target.value as DashboardPeriod;
                    setPeriod(value);
                    if (value !== "custom") setFinancialRange(dashboardRange(value));
                  }}
                  className="rounded-control border border-border bg-surface px-3 py-2 text-xs font-semibold text-fg"
                >
                  <option value="thisMonth">This Month</option>
                  <option value="lastMonth">Last Month</option>
                  <option value="last6Months">Last 6 Months</option>
                  <option value="thisYear">This Year</option>
                  <option value="custom">Custom Range</option>
                </select>
              }
            />
            {period === "custom" && (
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted">
                  From
                  <input
                    type="date"
                    value={financialRange.from}
                    max={financialRange.to}
                    onChange={(event) => setFinancialRange((range) => ({ ...range, from: event.target.value }))}
                    className="rounded-control border border-border bg-surface px-2 py-1.5 text-sm text-fg"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-muted">
                  To
                  <input
                    type="date"
                    value={financialRange.to}
                    min={financialRange.from}
                    onChange={(event) => setFinancialRange((range) => ({ ...range, to: event.target.value }))}
                    className="rounded-control border border-border bg-surface px-2 py-1.5 text-sm text-fg"
                  />
                </label>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard icon={Wallet} label="Total Contracted Business Value" value={amountLabel(summary?.business?.finance?.totalContractValuePaise)} href="/master-admin/client-finances" tone="accent" />
              <StatCard icon={CircleDollarSign} label="Total Verified Collections" value={amountLabel(summary?.business?.finance?.verifiedCollectionsPaise)} href="/master-admin/payments" tone="success" />
              <StatCard icon={TrendingUp} label="Total Outstanding Balance" value={amountLabel(summary?.business?.finance?.outstandingBalancePaise)} href="/master-admin/client-finances?outstandingOnly=true" tone="warning" />
              <StatCard icon={AlertCircle} label="Overdue Payment Amount" value={amountLabel(summary?.business?.finance?.overdueAmountPaise)} href="/master-admin/client-finances?overdueOnly=true" tone="red" />
              <StatCard icon={CalendarRange} label="Current Month Collections" value={amountLabel(summary?.business?.finance?.currentMonthCollectionsPaise)} href="/master-admin/payments" tone="info" />
              <StatCard icon={ShieldAlert} label="Pending Verification Amount" value={amountLabel(summary?.business?.finance?.pendingVerificationPaise)} href="/master-admin/payments?pendingVerificationOnly=true" tone="neutral" />
            </div>
          </Card>

        </section>
      )}

      <section>
        <Card>
        <CardHeader title="Business Operations" subtitle="Current operational counts across leads, clients, work, quotations, and the team." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard icon={Inbox} label="Total Leads" value={totalLeadsCount} tone="red" href="/master-admin/leads" />
          <StatCard icon={Sparkles} label="New Leads" value={newLeads} href="/master-admin/leads?status=New" tone="accent" />
          <StatCard icon={Users} label="Active Clients" value={summary?.business?.activeClients ?? 0} href="/master-admin/client-finances" tone="info" />
          <StatCard icon={Activity} label="Active Work" value={summary?.activeWork ?? 0} href="/master-admin/work" tone="accent" />
          <StatCard icon={Clock} label="Pending Work Review" value={summary?.pendingReview ?? 0} href="/master-admin/work?status=SUBMITTED" tone="warning" />
          <StatCard icon={CheckCircle2} label="Completed Work" value={summary?.completed ?? 0} href="/master-admin/work?status=COMPLETED" tone="success" />
          <StatCard icon={Users} label="Active Employees" value={summary?.employees ?? 0} href="/master-admin/employees" tone="neutral" />
          <StatCard icon={FileText} label="Accepted Quotations" value={summary?.acceptedQuotations ?? 0} href="/master-admin/quotations?status=ACCEPTED" tone="success" />
        </div>
        </Card>
      </section>

      {user?.role === "MASTER_ADMIN" && (
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader title="Monthly Business Performance" subtitle="Accepted contract value compared with verified net collections." />
            <div className="mb-3 flex flex-wrap gap-4 text-[11px] font-semibold text-muted">
              <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-accent" /> Accepted contract value</span>
              <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-success" /> Verified collections</span>
            </div>
            <BarChart
              data={(summary?.business?.finance?.monthlyPerformance ?? []).map((item) => ({
                label: item.label,
                value: item.acceptedContractValuePaise,
                values: [item.acceptedContractValuePaise, item.collectionsPaise],
              }))}
              series={[
                { label: "Accepted contract", color: "var(--accent)" },
                { label: "Verified collections", color: "var(--success)" },
              ]}
              valueFormatter={(value) => `₹${(value / 100).toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 })}`}
            />
          </Card>
          <Card>
            <CardHeader title="Payment Collection Status" subtitle="Verified collections and current outstanding; pending verification is separate." />
            <DonutChart
              data={[
                { label: "Verified collections", value: summary?.business?.finance?.verifiedCollectionsPaise ?? 0, color: "var(--success)" },
                { label: "Outstanding balance", value: summary?.business?.finance?.outstandingBalancePaise ?? 0, color: "var(--warning)" },
              ]}
            />
            {(summary?.business?.finance?.overpaidPaise ?? 0) > 0 && (
              <p className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-xs text-warning">
                Overpayments are not added to outstanding: {amountLabel(summary?.business?.finance?.overpaidPaise)}.
              </p>
            )}
            {(summary?.business?.finance?.reconciliationExceptions ?? 0) > 0 && (
              <p className="mt-2 text-xs text-muted">
                {summary?.business?.finance?.reconciliationExceptions} account(s) require reconciliation.
              </p>
            )}
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader title="Outstanding Dues Aging" subtitle="Each scheduled balance appears in one aging bucket; unscheduled balances are separate." />
            <BarChart
              data={[
                { label: "Not Yet Due", value: summary?.business?.finance?.aging.notYetDuePaise ?? 0 },
                { label: "1–30 Days", value: summary?.business?.finance?.aging.days1To30Paise ?? 0 },
                { label: "31–60 Days", value: summary?.business?.finance?.aging.days31To60Paise ?? 0 },
                { label: "61–90 Days", value: summary?.business?.finance?.aging.days61To90Paise ?? 0 },
                { label: "Over 90 Days", value: summary?.business?.finance?.aging.over90DaysPaise ?? 0 },
                { label: "Unscheduled", value: summary?.business?.finance?.aging.unscheduledOutstandingPaise ?? 0 },
              ]}
              height={150}
              color="var(--warning)"
              valueFormatter={(value) => `₹${(value / 100).toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 })}`}
            />
          </Card>
        </section>
      )}

      <Card>
        <CardHeader title="Pending Action Center" subtitle="Live queues needing review or follow-up." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[
            ...(user?.role === "MASTER_ADMIN" ? [
              { label: "Pending payment verification", value: summary?.business?.pendingActions.pendingPaymentVerifications ?? 0, detail: amountLabel(summary?.business?.pendingActions.pendingVerificationAmountPaise), href: "/master-admin/payments?pendingVerificationOnly=true" },
              { label: "Overdue client payments", value: summary?.business?.pendingActions.overdueClientPayments ?? 0, detail: amountLabel(summary?.business?.pendingActions.overdueClientPaymentAmountPaise), href: "/master-admin/client-finances?overdueOnly=true" },
            ] : []),
            { label: "Quotations pending approval", value: summary?.business?.pendingActions.pendingQuotationApproval ?? 0, href: "/master-admin/quotations?status=PENDING_APPROVAL" },
            { label: "Accepted quotations awaiting work", value: summary?.business?.pendingActions.acceptedAwaitingWorkAssignment ?? 0, href: "/master-admin/quotations?status=ACCEPTED&awaitingWorkAssignment=true" },
            { label: "Work pending review", value: summary?.business?.pendingActions.workPendingReview ?? 0, href: "/master-admin/work?status=SUBMITTED" },
            ...(user?.role === "MASTER_ADMIN" ? [
              { label: "Invoice approvals pending", value: summary?.business?.pendingActions.invoiceApprovalsPending ?? 0, href: "/master-admin/invoices?status=PENDING_APPROVAL" },
            ] : []),
            { label: "Deadline extensions pending", value: summary?.business?.pendingActions.pendingDeadlineExtensions ?? 0, href: "/master-admin/work?deadlineExtensionStatus=PENDING" },
            { label: "Active work blockers", value: summary?.business?.pendingActions.activeWorkBlockers ?? 0, href: "/master-admin/work?blockerStatus=ACTIVE" },
            { label: "Overdue follow-ups", value: summary?.business?.pendingActions.overdueFollowUps ?? 0, href: "/master-admin/follow-ups?bucket=overdue" },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="rounded-control border border-border bg-surface-2/50 p-3 transition-colors hover:border-accent/40 hover:bg-accent-soft">
              <p className="font-num text-2xl font-extrabold text-fg tabular-nums">{item.value}</p>
              <p className="mt-1 text-xs font-semibold leading-tight text-muted">{item.label}</p>
              {"detail" in item && item.detail && <p className="mt-1 text-[10px] font-semibold text-muted">{item.detail}</p>}
            </Link>
          ))}
        </div>
      </Card>

      {/* Phase 6: Lead-to-Work Conversion Pulse */}
      <Card>
        <CardHeader
          title="Lead-to-Work Conversion Overview"
          subtitle="Real-time counts across central Lead intake, Quotation acceptance, and converted Work Orders."
          action={
            <Link href="/master-admin/quotations" className="text-xs font-bold text-accent hover:underline">
              Quotations →
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: "Employee-Created Leads", value: summary?.employeeCreatedLeads ?? 0, href: "/master-admin/leads?creationSource=EMPLOYEE_MANUAL" },
            { label: "Unassigned Leads", value: summary?.unassignedLeads ?? 0, href: "/master-admin/leads" },
            { label: "Qualified Leads", value: summary?.qualifiedLeads ?? 0, href: "/master-admin/leads" },
            { label: "Quotes Awaiting Approval", value: summary?.quotationsAwaitingApproval ?? 0, href: "/master-admin/quotations" },
            { label: "Awaiting Customer Decision", value: summary?.quotationsAwaitingCustomerDecision ?? 0, href: "/master-admin/quotations" },
            { label: "Accepted Quotations", value: summary?.acceptedQuotations ?? 0, href: "/master-admin/quotations" },
            { label: "Converted Work Orders", value: summary?.convertedWorkOrders ?? 0, href: "/master-admin/work" },
            { label: "Active Work Orders", value: summary?.activeWorkOrders ?? summary?.activeWork ?? 0, href: "/master-admin/work" },
            { label: "Completed Work Orders", value: summary?.completedWorkOrders ?? summary?.completed ?? 0, href: "/master-admin/work?status=COMPLETED" },
          ].map((metric) => (
            <Link
              key={metric.label}
              href={metric.href}
              className="rounded-control border border-border bg-surface-2/60 p-3 transition-colors hover:border-border-strong"
            >
              <p className="text-[11px] font-medium text-muted">{metric.label}</p>
              <p className="mt-1 font-num text-xl font-extrabold text-fg tabular-nums">{metric.value}</p>
            </Link>
          ))}
        </div>
      </Card>

      <WorkflowPanel counts={summary?.business?.workflowStageCounts ?? {}} />

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Work Status" subtitle="Current work records by lifecycle status." />
          <DonutChart data={workStatusChart} />
        </Card>
        <Card>
          <CardHeader title="Quotation Status" subtitle="Current quotation versions; superseded versions are not counted as separate quotations." />
          <DonutChart data={quotationStatusChart} />
        </Card>
      </section>

      {/* Operational Insights Row: Lead Quality Mix + Customer Visits + Follow-ups */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Card 1: Lead Quality Breakdown */}
        <Card>
          <CardHeader
            title="Lead Quality Mix"
            subtitle="Click a category to filter Leads."
            action={
              <Link href="/master-admin/leads" className="text-xs font-bold text-accent hover:underline">
                All leads →
              </Link>
            }
          />
          {!leadStats ? (
            <div className="space-y-3">
              <div className="skeleton h-3 w-full" />
              <div className="grid grid-cols-2 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="skeleton h-12" />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                {qualityBuckets.map((b) =>
                  b.count > 0 ? (
                    <div
                      key={b.key}
                      title={`${b.label}: ${b.count}`}
                      className={qualityBarColors[b.key]}
                      style={{ width: `${(b.count / qualityTotal) * 100}%` }}
                    />
                  ) : null
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {qualityBuckets.map((b) => (
                  <Link
                    key={b.key}
                    href={`/master-admin/leads?quality=${b.key}`}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-2/60 px-3 py-2 transition-colors hover:border-border-strong"
                  >
                    {b.key === "UNCLASSIFIED" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                        <Flame className="h-3 w-3 opacity-60" /> Unclassified
                      </span>
                    ) : (
                      <QualityBadge quality={b.key} />
                    )}
                    <span className="font-num text-sm font-extrabold text-fg tabular-nums">{b.count}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Card 2: Customer Visits Today */}
        <Card>
          <CardHeader
            title="Customer Visits"
            subtitle="Scheduled site visits &amp; client meetings."
            action={
              <Link href="/master-admin/visits" className="text-xs font-bold text-accent hover:underline">
                Open visits →
              </Link>
            }
          />
          {!visitStats ? (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Today", value: visitStats.today, cls: "bg-accent-soft text-accent border-accent/25" },
                { label: "Upcoming", value: visitStats.upcoming, cls: "bg-info-soft text-info border-info/25" },
                { label: "Overdue", value: visitStats.overdue, cls: "bg-danger-soft text-danger border-danger/25" },
                { label: "Completed", value: visitStats.completed, cls: "bg-success-soft text-success border-success/25" },
              ].map((stat) => (
                <Link
                  key={stat.label}
                  href="/master-admin/visits"
                  className={`rounded-xl border p-3 transition-opacity hover:opacity-90 ${stat.cls}`}
                >
                  <p className="text-[11px] font-semibold opacity-85">{stat.label}</p>
                  <p className="mt-1 font-num text-2xl font-extrabold tabular-nums">{stat.value}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Card 3: Follow-up Overview */}
        <Card>
          <CardHeader
            title="Follow-up Overview"
            subtitle="Sales call queue &amp; review triggers."
            action={
              <Link href="/master-admin/follow-ups" className="text-xs font-bold text-accent hover:underline">
                View report →
              </Link>
            }
          />
          {followUpError ? (
            <p role="status" className="rounded-xl bg-warning-soft p-3 text-xs text-warning">
              Follow-up overview unavailable: {followUpError}
            </p>
          ) : followUpReport ? (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Never contacted", value: followUpReport.leadsNeverContacted, cls: "bg-surface-2/70 text-fg border-border" },
                { label: "Due today", value: followUpReport.dueToday, cls: "bg-warning-soft text-warning border-warning/25" },
                { label: "Overdue", value: followUpReport.overdue, cls: "bg-danger-soft text-danger border-danger/25" },
                { label: "Review required", value: followUpReport.reviewRequired, cls: "bg-info-soft text-info border-info/25" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href="/master-admin/follow-ups"
                  className={`rounded-xl border p-3 transition-opacity hover:opacity-90 ${item.cls}`}
                >
                  <p className="text-[11px] font-semibold opacity-85">{item.label}</p>
                  <p className="mt-1 font-num text-2xl font-extrabold tabular-nums">{item.value}</p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
          )}
        </Card>
      </div>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent Payments"
            subtitle="Latest five payment transactions; payment proof is never shown here."
            action={<Link href="/master-admin/payments" className="text-xs font-bold text-accent hover:underline">View all payments →</Link>}
          />
          {user?.role !== "MASTER_ADMIN" ? (
            <p className="rounded-control bg-surface-2 p-4 text-sm text-muted">Financial transaction details are available to Master Admins.</p>
          ) : !summary?.business?.finance?.recentPayments.length ? (
            <p className="rounded-control bg-surface-2 p-4 text-sm text-muted">No payment transactions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="border-b border-border text-[10px] uppercase tracking-wide text-muted">
                  <tr><th className="px-2 py-2">Client / Work</th><th className="px-2 py-2">Date</th><th className="px-2 py-2">Method</th><th className="px-2 py-2">Status</th><th className="px-2 py-2 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {summary.business.finance.recentPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="max-w-[200px] px-2 py-2.5">
                        <p className="truncate font-semibold text-fg">{payment.clientName || "Client"}</p>
                        <p className="truncate text-[10px] text-muted">{payment.workTitle}</p>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-muted">{shortDate(payment.paymentDate)}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-muted">{payment.paymentMethod.replaceAll("_", " ")}</td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <span className="rounded-full bg-surface-2 px-2 py-1 text-[10px] font-semibold text-muted">
                          {payment.entryType === "REVERSAL" ? "Reversal · " : ""}{payment.verificationStatus.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-semibold text-fg">
                        {payment.amountPaise < 0 ? `-${amountLabel(Math.abs(payment.amountPaise))}` : amountLabel(payment.amountPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Recent Leads"
            subtitle="Newest enquiries across WhatsApp, website and manual entry."
            action={
              <Link
                href="/master-admin/leads"
                className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-muted hover:bg-surface-2 hover:text-fg"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                View All
              </Link>
            }
          />
          {loading ? (
            <div className="space-y-2.5 py-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton h-12 w-full" />
              ))}
            </div>
          ) : (
            <LeadTable leads={leads.slice(0, 6)} compact dashboardCompact />
          )}
        </Card>
      </section>

      {user?.role === "MASTER_ADMIN" && (
        <Card>
          <CardHeader title="Top Outstanding Clients" subtitle="Five largest current client balances; overdue amounts are included in, not added to, outstanding." />
          {!summary?.business?.finance?.topOutstandingClients.length ? (
            <p className="rounded-control bg-surface-2 p-4 text-sm text-muted">No outstanding client balances.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {summary.business.finance.topOutstandingClients.map((client) => (
                <Link
                  key={client.clientId}
                  href={`/master-admin/client-finances/${client.clientId}`}
                  className="rounded-control border border-border bg-surface-2/50 p-3 transition-colors hover:border-accent/40 hover:bg-accent-soft"
                >
                  <p className="truncate text-sm font-bold text-fg">{client.clientName}</p>
                  <p className="mt-2 text-xs text-muted">Outstanding</p>
                  <p className="font-num text-sm font-extrabold text-fg">{amountLabel(client.outstandingBalancePaise)}</p>
                  <p className="mt-1 text-xs text-danger">Overdue {amountLabel(client.overdueAmountPaise)}</p>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      <WhatsAppOverviewCard
        connected={connected}
        messagesToday={summary?.messagesToday ?? 0}
        activeChats={summary?.whatsappChats ?? 0}
        newLeads={newLeads}
        unread={summary?.unreadMessages ?? 0}
      />

      <Link
        href="/master-admin/work"
        className="fixed bottom-[calc(56px+1rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-fg shadow-xl transition-transform hover:scale-105 sm:bottom-6 sm:right-6 lg:hidden"
        aria-label="Create work"
      >
        <Plus className="h-5 w-5" />
      </Link>

    </div>
  );
}
