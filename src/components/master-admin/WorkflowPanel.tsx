"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader } from "./ui/Card";

const stages: Array<{ key: string; label: string; href: string }> = [
  { key: "newLeads", label: "New Leads", href: "/master-admin/leads?status=New" },
  { key: "requirementsCollected", label: "Requirements", href: "/master-admin/leads" },
  { key: "followUpsLogged", label: "Follow-ups", href: "/master-admin/follow-ups" },
  { key: "quotationsCreated", label: "Quotations", href: "/master-admin/quotations" },
  { key: "quotationsApprovedOrSent", label: "Approved / Sent", href: "/master-admin/quotations?status=SENT" },
  { key: "customerAccepted", label: "Customer Accepted", href: "/master-admin/quotations?status=ACCEPTED" },
  { key: "poVerifiedOrWaived", label: "PO Verified / Waived", href: "/master-admin/quotations?poStatus=VERIFIED" },
  { key: "workAssigned", label: "Work Assigned", href: "/master-admin/work?status=ASSIGNED" },
  { key: "workInProgress", label: "In Progress", href: "/master-admin/work?status=IN_PROGRESS" },
  { key: "workSubmittedOrUnderReview", label: "Review Queue", href: "/master-admin/work?status=SUBMITTED" },
  { key: "workCompleted", label: "Work Completed", href: "/master-admin/work?status=COMPLETED" },
  { key: "deliveriesConfirmed", label: "Client Confirmed Delivery", href: "/master-admin/deliveries?status=CLIENT_CONFIRMED" },
  { key: "feedbackScheduledOrCompleted", label: "Feedback & NPS", href: "/master-admin/feedback" },
];

export function WorkflowPanel({ counts }: { counts: Record<string, number> }) {
  const reduceMotion = useReducedMotion();
  const values = stages.map((stage) => counts[stage.key] ?? 0);
  const max = Math.max(...values, 1);

  return (
    <Card>
      <CardHeader
        title="End-to-End Business Workflow"
        subtitle="Persisted module stage counts across Lead → Quotation → Follow-up → Customer Decision → Commercial Confirmation → Execution → Delivery → Feedback."
      />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7">
        {stages.map((stage, index) => {
          const value = values[index];
          return (
            <Link key={stage.key} href={stage.href} className="group relative rounded-card">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduceMotion ? { duration: 0 } : { delay: index * 0.025, duration: 0.25 }}
                className="flex h-full flex-col justify-between rounded-card border border-border bg-surface-2/60 p-3 transition-colors group-hover:border-accent/40 group-hover:bg-accent-soft"
              >
                <p className="font-num text-xl font-extrabold text-fg tabular-nums">{value}</p>
                <p className="mt-1 text-[11px] font-semibold leading-tight text-muted">{stage.label}</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(value / max) * 100}%` }} />
                </div>
              </motion.div>
              {index < stages.length - 1 && (
                <ChevronRight
                  className="absolute -right-2 top-1/2 z-10 hidden h-3.5 w-3.5 -translate-y-1/2 text-subtle xl:block"
                  aria-hidden
                />
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted">
        Each domain tracks its own authoritative lifecycle: accepted quotation versions remain separate from new drafts, rejected versions stay distinct from permanently closed-lost leads, PO verification is separate from advance payment receipts, and internal work completion stays independent of client-confirmed delivery.
      </p>
    </Card>
  );
}
