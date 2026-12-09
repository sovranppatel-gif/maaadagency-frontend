"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Card, CardHeader } from "./ui/Card";
import type { DashboardSummary } from "@/lib/api/analytics";
import { formatPaise } from "@/lib/api/quotations";

interface ActionItem {
  label: string;
  value: number;
  detail?: string;
  href: string;
}

interface ActionGroup {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: ActionItem[];
}

function amountLabel(paise: number | undefined) {
  const amount = paise ?? 0;
  return amount < 0 ? `-${formatPaise(Math.abs(amount))}` : formatPaise(amount);
}

export function PendingActionCenter({
  summary,
  isMasterAdmin,
}: {
  summary: DashboardSummary | null;
  isMasterAdmin: boolean;
}) {
  const p = summary?.business?.pendingActions;

  const groups: ActionGroup[] = [
    {
      id: "sales",
      title: "Sales",
      defaultOpen: true,
      items: [
        { label: "Unassigned leads", value: p?.unassignedLeads ?? summary?.unassignedLeads ?? 0, href: "/master-admin/leads?employeeId=unassigned" },
        { label: "Follow-ups due today", value: p?.followUpsDueToday ?? summary?.followUpsDueToday ?? 0, href: "/master-admin/follow-ups?bucket=due_today" },
        { label: "Overdue follow-ups", value: p?.overdueFollowUps ?? 0, href: "/master-admin/follow-ups?bucket=overdue" },
        { label: "Quotation approvals pending", value: p?.pendingQuotationApproval ?? 0, href: "/master-admin/quotations?status=PENDING_APPROVAL" },
        { label: "Acceptance awaiting verification", value: p?.customerAcceptanceAwaitingVerification ?? 0, href: "/master-admin/quotations?status=ACCEPTED&awaitingWorkAssignment=true" },
      ],
    },
    {
      id: "commercial",
      title: "Commercial Confirmation",
      defaultOpen: true,
      items: [
        { label: "Purchase Orders pending", value: p?.poPendingCount ?? summary?.commercial?.poPendingCount ?? 0, href: "/master-admin/quotations?poStatus=PENDING" },
        { label: "PO awaiting verification", value: p?.poAwaitingVerificationCount ?? summary?.commercial?.poAwaitingVerificationCount ?? 0, href: "/master-admin/quotations?poStatus=AWAITING_VERIFICATION" },
        { label: "Required advances pending", value: p?.advancePendingCount ?? summary?.commercial?.advancePendingCount ?? 0, href: "/master-admin/quotations?status=ACCEPTED" },
      ],
    },
    {
      id: "execution",
      title: "Work Execution",
      defaultOpen: true,
      items: [
        { label: "Unassigned work", value: p?.unassignedWorkOrders ?? 0, href: "/master-admin/work?status=UNASSIGNED" },
        { label: "Overdue work", value: p?.overdueWorkOrders ?? summary?.overdueWorkOrders ?? 0, href: "/master-admin/work?overdueOnly=true" },
        { label: "Work review pending", value: p?.workPendingReview ?? 0, href: "/master-admin/work?status=SUBMITTED" },
        { label: "Deadline extension requests", value: p?.pendingDeadlineExtensions ?? 0, href: "/master-admin/work?deadlineExtensionStatus=PENDING" },
        { label: "Active work blockers", value: p?.activeWorkBlockers ?? 0, href: "/master-admin/work?blockerStatus=ACTIVE" },
      ],
    },
    {
      id: "printing-display",
      title: "Printing & Display",
      items: [
        { label: "Design approvals pending", value: p?.designApprovalsPending ?? 0, href: "/master-admin/work?executionFilter=DESIGN_APPROVAL_PENDING" },
        { label: "Printing in progress", value: p?.printingInProgress ?? 0, href: "/master-admin/work?executionFilter=PRINTING_IN_PROGRESS" },
        { label: "Quality checks pending", value: p?.qualityChecksPending ?? 0, href: "/master-admin/work?executionFilter=QUALITY_CHECK_PENDING" },
        { label: "Installation pending", value: p?.installationPending ?? 0, href: "/master-admin/work?executionFilter=INSTALLATION_PENDING" },
        { label: "Display proof verification", value: p?.displayProofPending ?? 0, href: "/master-admin/work?executionFilter=DISPLAY_PROOF_PENDING" },
        { label: "Campaigns expiring soon", value: p?.campaignsExpiringSoon ?? 0, href: "/master-admin/work?executionFilter=CAMPAIGN_EXPIRING_SOON" },
      ],
    },
    {
      id: "delivery",
      title: "Delivery",
      items: [
        { label: "Ready for delivery", value: p?.readyForDelivery ?? 0, href: "/master-admin/deliveries?status=READY_FOR_DELIVERY" },
        { label: "Deliveries scheduled today", value: p?.deliveriesScheduledToday ?? 0, href: "/master-admin/deliveries" },
        { label: "Overdue deliveries", value: p?.overdueDeliveries ?? 0, href: "/master-admin/deliveries?overdue=true" },
        { label: "Delivery verification pending", value: p?.deliveryVerificationPending ?? 0, href: "/master-admin/deliveries?verificationStatus=PENDING" },
      ],
    },
    {
      id: "feedback",
      title: "Feedback & Complaints",
      items: [
        { label: "Feedback calls due", value: p?.feedbackCallsDue ?? 0, href: "/master-admin/feedback" },
        { label: "Overdue feedback calls", value: p?.overdueFeedbackCalls ?? 0, href: "/master-admin/feedback?overdue=true" },
        { label: "Open complaints", value: p?.openComplaints ?? 0, href: "/master-admin/feedback?tab=complaints&status=OPEN" },
        { label: "Overdue complaint resolutions", value: p?.overdueComplaints ?? 0, href: "/master-admin/feedback?tab=complaints&overdue=true" },
      ],
    },
    ...(isMasterAdmin
      ? [
          {
            id: "finance",
            title: "Finance",
            defaultOpen: true,
            items: [
              {
                label: "Payment verification pending",
                value: p?.pendingPaymentVerifications ?? 0,
                detail: amountLabel(p?.pendingVerificationAmountPaise),
                href: "/master-admin/payments?pendingVerificationOnly=true",
              },
              {
                label: "Invoice approvals pending",
                value: p?.invoiceApprovalsPending ?? 0,
                href: "/master-admin/invoices?status=PENDING_APPROVAL",
              },
              {
                label: "Overdue outstanding payments",
                value: p?.overdueClientPayments ?? 0,
                detail: amountLabel(p?.overdueClientPaymentAmountPaise),
                href: "/master-admin/client-finances?overdueOnly=true",
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <Card>
      <CardHeader
        title="Pending Action Center"
        subtitle="Compact grouped operational queues across all agency workflows; click any item to open the filtered list."
      />
      <div className="space-y-2.5">
        {groups.map((group) => {
          const groupTotal = group.items.reduce((sum, item) => sum + Number(item.value || 0), 0);
          return (
            <details
              key={group.id}
              open={group.defaultOpen || groupTotal > 0}
              className="group rounded-card border border-border bg-surface-2/35"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-extrabold text-fg hover:bg-surface-2/60">
                <span className="flex items-center gap-2">
                  <span>{group.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-num text-[11px] font-bold tabular-nums ${
                      groupTotal > 0
                        ? "bg-accent-soft text-accent"
                        : "bg-surface text-muted"
                    }`}
                  >
                    {groupTotal}
                  </span>
                </span>
                <ChevronDown
                  className="h-4 w-4 text-muted transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <div className="grid grid-cols-2 gap-2.5 border-t border-border/60 p-3 sm:grid-cols-3 lg:grid-cols-5">
                {group.items.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="rounded-control border border-border bg-surface p-2.5 transition-colors hover:border-accent/40 hover:bg-accent-soft"
                  >
                    <p className="font-num text-xl font-extrabold text-fg tabular-nums">{item.value}</p>
                    <p className="mt-0.5 text-[11px] font-semibold leading-tight text-muted">
                      {item.label}
                    </p>
                    {item.detail && (
                      <p className="mt-1 font-num text-[10px] font-semibold text-muted">
                        {item.detail}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </Card>
  );
}
