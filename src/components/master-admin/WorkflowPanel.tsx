"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader } from "./ui/Card";

const stages: Array<{ key: string; label: string; href: string }> = [
  { key: "newLeads", label: "New Lead", href: "/master-admin/leads?status=New" },
  { key: "requirementsCollected", label: "Requirement Collected", href: "/master-admin/leads" },
  { key: "quotationsCreated", label: "Quotation Created", href: "/master-admin/quotations" },
  { key: "quotationsApprovedOrSent", label: "Quotation Approved / Sent", href: "/master-admin/quotations" },
  { key: "customerAccepted", label: "Customer Accepted", href: "/master-admin/quotations?status=ACCEPTED" },
  { key: "workAssigned", label: "Work Assigned", href: "/master-admin/work?status=ASSIGNED" },
  { key: "workInProgress", label: "Work In Progress", href: "/master-admin/work?status=IN_PROGRESS" },
  { key: "workSubmittedOrUnderReview", label: "Work Submitted / Under Review", href: "/master-admin/work?status=SUBMITTED" },
  { key: "workCompleted", label: "Work Completed", href: "/master-admin/work?status=COMPLETED" },
];

export function WorkflowPanel({ counts }: { counts: Record<string, number> }) {
  const reduceMotion = useReducedMotion();
  const values = stages.map((stage) => counts[stage.key] ?? 0);
  const max = Math.max(...values, 1);

  return (
    <Card>
      <CardHeader
        title="Lead-to-Work Conversion"
        subtitle="Current records at each stage; these are stage counts, not cumulative funnel totals."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
        {stages.map((stage, index) => {
          const value = values[index];
          return (
            <Link key={stage.key} href={stage.href} className="group relative rounded-card">
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduceMotion ? { duration: 0 } : { delay: index * 0.03, duration: 0.28 }}
                className="flex h-full flex-col justify-between rounded-card border border-border bg-surface-2/60 p-3 transition-colors group-hover:border-accent/40 group-hover:bg-accent-soft"
              >
                <p className="font-num text-2xl font-extrabold text-fg tabular-nums">{value}</p>
                <p className="mt-1 text-xs font-semibold leading-tight text-muted">{stage.label}</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(value / max) * 100}%` }} />
                </div>
              </motion.div>
              {index < stages.length - 1 && (
                <ChevronRight className="absolute -right-2.5 top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 text-subtle xl:block" aria-hidden />
              )}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}
