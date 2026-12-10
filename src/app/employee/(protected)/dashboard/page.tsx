"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Inbox,
  MapPin,
  PlusCircle,
} from "lucide-react";
import { FeedbackIndicators } from "@/components/feedback/FeedbackIntegration";
import { StatCard } from "@/components/master-admin/StatCard";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { getEmployeeDashboardSummary, type EmployeeDashboardSummary } from "@/lib/api/analytics";
import { getEmployee } from "@/lib/api/employees";
import { getLeadStats, type LeadStats } from "@/lib/api/leads";
import { getUnreadCount } from "@/lib/api/notifications";
import { getFollowUpSummary, type FollowUpSummary } from "@/lib/api/followUps";
import { getVisitStats, type VisitStats } from "@/lib/api/visits";
import { getWorkStats, getWorksPage, type WorkStats } from "@/lib/api/works";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import { useLiveRefreshKey } from "@/lib/live-sync";
import type { EmployeeProfile, Work } from "@/lib/types";

interface DashboardData {
  employee: EmployeeProfile;
  leads: LeadStats;
  works: WorkStats;
  upcoming: Work[];
  upcomingCount: number;
  unread: number;
  empSummary: EmployeeDashboardSummary | null;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <FeedbackIndicators />
      <div className="skeleton h-28 w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-36" />
        ))}
      </div>
      <div className="skeleton h-32 w-full" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
      </div>
    </div>
  );
}

export default function EmployeeDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [followUpSummary, setFollowUpSummary] = useState<FollowUpSummary | null>(null);
  const [followUpError, setFollowUpError] = useState("");
  const [visitStats, setVisitStats] = useState<VisitStats | null>(null);
  const liveKey = useLiveRefreshKey(["leads", "follow-ups", "visits", "quotations", "works", "deliveries", "feedback", "complaints", "notifications", "employees"]);

  useEffect(() => {
    if (!user?.employeeId) return;
    let active = true;

    Promise.all([
      getEmployee(user.employeeId),
      getLeadStats(),
      getWorkStats(),
      getWorksPage({ page: 1, limit: 5, sort: "deadline", upcomingOnly: "true" }),
      getUnreadCount(),
      getEmployeeDashboardSummary().catch(() => null),
    ])
      .then(([employee, leads, works, upcomingPage, unread, empSummary]) => {
        if (!active) return;
        if (!employee) {
          setError("Your employee profile could not be found. Contact your Master Admin.");
          return;
        }
        setData({
          employee,
          leads,
          works,
          upcoming: upcomingPage.works,
          upcomingCount: upcomingPage.meta.total,
          unread,
          empSummary,
        });
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.employeeId, liveKey]);

  useEffect(() => {
    if (!user?.employeeId) return;
    let active = true;
    getFollowUpSummary()
      .then((summary) => {
        if (!active) return;
        setFollowUpSummary(summary);
        setFollowUpError("");
      })
      .catch((reason: unknown) => {
        if (active) setFollowUpError(reason instanceof Error ? reason.message : "Could not load follow-up summary.");
      });
    getVisitStats()
      .then((summary) => {
        if (active) setVisitStats(summary);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [user?.employeeId, liveKey]);

  if (!user?.employeeId) {
    return (
      <p role="alert" className="rounded-card border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
        No employee profile is linked to this account. Contact your Master Admin.
      </p>
    );
  }

  if (loading) return <DashboardSkeleton />;

  if (error || !data) {
    return (
      <div role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
        {error || "Dashboard data is unavailable."}
      </div>
    );
  }

  const activeLeads = Math.max(
    0,
    data.leads.total - (data.leads.byStatus.Approved ?? 0) - (data.leads.byStatus.Completed ?? 0)
  );
  const openTasks = Math.max(0, data.works.total - data.works.COMPLETED - data.works.APPROVED);
  const completionPct =
    data.works.total > 0 ? Math.round(((data.works.COMPLETED + data.works.APPROVED) / data.works.total) * 100) : 0;

  const taskPipelineStats = [
    { label: "Total Tasks", value: data.works.total, icon: ClipboardList, tint: "text-fg" },
    { label: "In Progress", value: data.works.IN_PROGRESS, icon: Clock3, tint: "text-info" },
    { label: "Pending Review", value: data.works.SUBMITTED, icon: CalendarClock, tint: "text-warning" },
    { label: "Completed", value: data.works.COMPLETED, icon: CheckCircle2, tint: "text-success" },
    { label: "Unread Alerts", value: data.unread, icon: Bell, tint: "text-accent" },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome Header matching Master Admin header card style */}
      <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {data.employee.code && (
                <span className="rounded-control border border-border bg-surface-2 px-2 py-0.5 font-num text-[11px] font-semibold text-muted">
                  {data.employee.code}
                </span>
              )}
              {data.employee.department && (
                <span className="rounded-control bg-accent-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                  {data.employee.department}
                </span>
              )}
              <StatusBadge status={data.employee.availability ?? "Available"} />
            </div>
            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
              Welcome back, {data.employee.name}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {data.employee.role} · Track assigned leads, follow-ups, visits, and active deliverables from one workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/employee/leads/new"
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden />
              Add New Lead
            </Link>
            <Link
              href="/employee/leads"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <Inbox className="h-3.5 w-3.5 text-muted" aria-hidden />
              My Leads
            </Link>
            <Link
              href="/employee/follow-ups"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <CalendarClock className="h-3.5 w-3.5 text-muted" aria-hidden />
              Follow-ups
            </Link>
            <Link
              href="/employee/visits"
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:border-border-strong"
            >
              <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden />
              Visits
            </Link>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid matching Master Admin StatCard pattern */}
      <section aria-label="Primary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Inbox}
          label="My Leads"
          value={data.empSummary?.myLeads ?? data.leads.total}
          hint={`${data.empSummary?.leadsCreatedByMe ?? data.leads.createdByMe ?? 0} created by me`}
          href="/employee/leads"
          tone="red"
          index={0}
        />
        <StatCard
          icon={FileText}
          label="My Quotations"
          value={data.empSummary?.myQuotations ?? 0}
          hint={`${activeLeads} active assigned leads`}
          href="/employee/quotations"
          tone="info"
          index={1}
        />
        <StatCard
          icon={ClipboardList}
          label="My Assigned Work Orders"
          value={data.empSummary?.myAssignedWorkOrders ?? data.works.total}
          hint={`${openTasks} open (${data.works.IN_PROGRESS} in progress)`}
          href="/employee/tasks"
          tone="warning"
          index={2}
        />
        <StatCard
          icon={CalendarDays}
          label="Upcoming Deadlines"
          value={data.upcomingCount}
          hint={`${data.empSummary?.myVisits ?? visitStats?.upcoming ?? 0} visits · ${data.empSummary?.myFollowUps ?? 0} follow-ups`}
          href="/employee/tasks"
          tone="success"
          index={3}
        />
      </section>

      {/* Work & Alert Pulse */}
      <Card>
        <CardHeader
          title="Work & Alert Pulse"
          subtitle="Snapshot of task workflow progression and unread notices."
          action={
            <span className="font-num text-xs font-semibold text-muted tabular-nums">
              {completionPct}% completed
            </span>
          }
        />

        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${completionPct}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {taskPipelineStats.map(({ label, value, icon: Icon, tint }) => (
            <div key={label} className="rounded-control border border-border bg-surface-2/60 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">{label}</span>
                <Icon className={`h-3.5 w-3.5 ${tint}`} aria-hidden />
              </div>
              <p className="mt-1 font-num text-xl font-extrabold text-fg tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Role-aware Sales & Execution Action Queues */}
      {(data.empSummary?.sales || data.empSummary?.execution) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {data.empSummary?.sales && (
            <Card>
              <CardHeader
                title="Sales Pipeline & Commercial Actions"
                subtitle="Authorized Sales follow-ups, quotation actions, Purchase Order uploads, and post-delivery calls."
              />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  { label: "Assigned Leads", value: data.empSummary.sales.assignedLeads, href: "/employee/leads" },
                  { label: "Follow-ups Due Today", value: data.empSummary.sales.followUpsDueToday, href: "/employee/follow-ups" },
                  { label: "Overdue Follow-ups", value: data.empSummary.sales.overdueFollowUps, href: "/employee/follow-ups" },
                  { label: "Quotation Actions Pending", value: data.empSummary.sales.quotationsPending, href: "/employee/quotations" },
                  { label: "Customer Acceptance Follow-ups", value: data.empSummary.sales.customerAcceptanceFollowUps, href: "/employee/quotations?status=SENT" },
                  { label: "PO Submissions Needed", value: data.empSummary.sales.poSubmissionsPending, href: "/employee/quotations?poStatus=PENDING" },
                  { label: "Assigned Feedback Calls", value: data.empSummary.sales.assignedFeedbackCalls, href: "/employee/feedback" },
                ].map((metric) => (
                  <Link
                    key={metric.label}
                    href={metric.href}
                    className="rounded-control border border-border bg-surface-2/60 p-3 transition-colors hover:border-accent/40 hover:bg-accent-soft"
                  >
                    <p className="font-num text-xl font-extrabold text-fg tabular-nums">{metric.value}</p>
                    <p className="mt-0.5 text-[11px] font-semibold leading-tight text-muted">{metric.label}</p>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {data.empSummary?.execution && (
            <Card className={data.empSummary?.sales ? "" : "lg:col-span-2"}>
              <CardHeader
                title="Execution, Delivery & Complaint Responsibilities"
                subtitle="Assignment-scoped deadlines, printing/display responsibilities, deliveries, and complaint tasks."
              />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Assigned Work", value: data.empSummary.execution.assignedWork, href: "/employee/tasks" },
                  { label: "Today's Deadlines", value: data.empSummary.execution.todayDeadlines, href: "/employee/tasks" },
                  { label: "Overdue Work", value: data.empSummary.execution.overdueWork, href: "/employee/tasks" },
                  { label: "Printing Work", value: data.empSummary.execution.printingResponsibilities, href: "/employee/tasks" },
                  { label: "Installation Sites", value: data.empSummary.execution.installationLocations, href: "/employee/tasks" },
                  { label: "Assigned Deliveries", value: data.empSummary.execution.assignedDeliveries, href: "/employee/deliveries" },
                  { label: "Assigned Complaints", value: data.empSummary.execution.assignedComplaints, href: "/employee/feedback?tab=complaints" },
                  { label: "Pending Review / Changes", value: data.empSummary.execution.pendingSubmissionsAndApprovals, href: "/employee/tasks" },
                ].map((metric) => (
                  <Link
                    key={metric.label}
                    href={metric.href}
                    className="rounded-control border border-border bg-surface-2/60 p-3 transition-colors hover:border-accent/40 hover:bg-accent-soft"
                  >
                    <p className="font-num text-xl font-extrabold text-fg tabular-nums">{metric.value}</p>
                    <p className="mt-0.5 text-[11px] font-semibold leading-tight text-muted">{metric.label}</p>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Follow-up & Customer Visit Summary Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Follow-up Schedule"
            subtitle="Live call reminders & review queue."
            action={
              <Link href="/employee/follow-ups" className="text-xs font-bold text-accent hover:underline">
                View all →
              </Link>
            }
          />

          {followUpError ? (
            <p role="status" className="rounded-control bg-warning-soft p-3 text-xs text-warning">
              Follow-up summary unavailable: {followUpError}
            </p>
          ) : followUpSummary ? (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Upcoming", count: followUpSummary.upcoming, cls: "bg-surface-2/70 text-fg border-border" },
                { label: "Due today", count: followUpSummary.dueToday, cls: "bg-warning-soft text-warning border-warning/25" },
                { label: "Overdue", count: followUpSummary.overdue, cls: "bg-danger-soft text-danger border-danger/25" },
                { label: "Awaiting review", count: followUpSummary.reviewRequired, cls: "bg-info-soft text-info border-info/25" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href="/employee/follow-ups"
                  className={`rounded-card border p-3 transition-opacity hover:opacity-90 ${item.cls}`}
                >
                  <p className="text-[11px] font-semibold opacity-85">{item.label}</p>
                  <p className="mt-1 font-num text-2xl font-extrabold tabular-nums">{item.count}</p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton h-16" />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Customer Visits"
            subtitle="Site visits & client meetings assigned to you."
            action={
              <Link href="/employee/visits" className="text-xs font-bold text-accent hover:underline">
                Open visits →
              </Link>
            }
          />

          {visitStats ? (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Today's visits", count: visitStats.today, cls: "bg-accent-soft text-accent border-accent/25" },
                { label: "Upcoming", count: visitStats.upcoming, cls: "bg-info-soft text-info border-info/25" },
                { label: "Overdue", count: visitStats.overdue, cls: "bg-danger-soft text-danger border-danger/25" },
                { label: "Completed", count: visitStats.completed, cls: "bg-success-soft text-success border-success/25" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href="/employee/visits"
                  className={`rounded-card border p-3 transition-opacity hover:opacity-90 ${item.cls}`}
                >
                  <p className="text-[11px] font-semibold opacity-85">{item.label}</p>
                  <p className="mt-1 font-num text-2xl font-extrabold tabular-nums">{item.count}</p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton h-16" />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Upcoming Deadlines matching Master Admin Table + Mobile Cards */}
      <Card>
        <CardHeader
          title="Upcoming Deadlines"
          subtitle="Your next open deliverables sorted by nearest due date."
          action={
            <Link
              href="/employee/tasks"
              className="inline-flex items-center gap-1 rounded-control border border-border px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden />
              View all tasks
            </Link>
          }
        />

        {data.upcoming.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="All caught up"
            description="No open tasks with upcoming deadlines right now."
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="whitespace-nowrap px-3 py-3">Task</th>
                    <th className="whitespace-nowrap px-3 py-3">Client</th>
                    <th className="whitespace-nowrap px-3 py-3">Service</th>
                    <th className="whitespace-nowrap px-3 py-3">Deadline</th>
                    <th className="whitespace-nowrap px-3 py-3">Progress</th>
                    <th className="whitespace-nowrap px-3 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.upcoming.map((work) => {
                    const progress = Math.min(100, Math.max(0, work.progress ?? 0));
                    return (
                      <tr
                        key={work.id}
                        className="border-b border-border transition-colors last:border-0 hover:bg-surface-2/60"
                      >
                        <td className="px-3 py-3">
                          <Link
                            href={`/employee/tasks/${work.code ?? work.id}`}
                            className="group block"
                          >
                            <p className="max-w-[260px] truncate font-bold text-fg group-hover:text-accent">
                              {work.title}
                            </p>
                            <p className="font-num text-xs text-muted">{work.code ?? "TASK"}</p>
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-fg">{work.clientName}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-muted">{work.service}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-num text-xs font-semibold text-fg tabular-nums">
                          {formatDate(work.deadline)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                              <div
                                className={progress === 100 ? "h-full rounded-full bg-success" : "h-full rounded-full bg-accent"}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <span className="font-num text-xs font-semibold text-muted tabular-nums">{progress}%</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <StatusBadge status={work.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 md:hidden">
              {data.upcoming.map((work) => {
                const progress = Math.min(100, Math.max(0, work.progress ?? 0));
                return (
                  <Link
                    key={work.id}
                    href={`/employee/tasks/${work.code ?? work.id}`}
                    className="block rounded-card border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-fg">{work.title}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {work.code ?? "TASK"} · {work.clientName}
                        </p>
                      </div>
                      <StatusBadge status={work.status} />
                    </div>
                    <p className="mt-2 text-xs text-muted">{work.service}</p>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex flex-1 items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
                        </div>
                        <span className="font-num text-xs font-semibold text-muted tabular-nums">{progress}%</span>
                      </div>
                      <span className="rounded-control border border-border bg-surface-2 px-2 py-0.5 font-num text-[11px] font-semibold text-fg tabular-nums">
                        Due {formatDate(work.deadline)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
