"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FilePlus2 } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { formatPaise, formatQuotationDate, getQuotationsPage, type CustomerDecisionStatus, type Quotation } from "@/lib/api/quotations";

function decisionBadge(status?: CustomerDecisionStatus) {
  const effective = status ?? "NOT_SENT";
  if (effective === "ACCEPTED") return { label: "Customer Accepted", cls: "bg-success-soft text-success" };
  if (effective === "REJECTED") return { label: "Customer Rejected", cls: "bg-danger-soft text-danger" };
  if (effective === "CHANGES_REQUESTED") return { label: "Changes Requested", cls: "bg-warning-soft text-warning" };
  if (effective === "SENT") return { label: "Awaiting Customer", cls: "bg-info-soft text-info" };
  return { label: "Not Sent", cls: "bg-surface-2 text-muted" };
}

export function LeadQuotationPanel({
  leadId,
  audience,
}: {
  leadId: string;
  audience: "admin" | "employee";
}) {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const root = audience === "admin" ? "/master-admin" : "/employee";

  useEffect(() => {
    let active = true;
    getQuotationsPage({ leadId, page: 1, limit: 10 })
      .then(({ quotations: result }) => {
        if (!active) return;
        setQuotations(result);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load linked quotations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId]);

  return (
    <Card padded={false} className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-fg">Linked quotations &amp; customer acceptance</h2>
          <p className="mt-1 text-xs text-muted">Internal approval, customer decision, and Work Order conversion are tracked independently.</p>
        </div>
        <Link href={`${root}/quotations/new?leadId=${encodeURIComponent(leadId)}`} className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2">
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden /> New quote
        </Link>
      </div>

      {error && <p role="status" className="rounded-control bg-warning-soft p-3 text-xs text-warning">{error}</p>}
      {loading ? <p className="py-3 text-sm text-muted">Loading quotations…</p> : quotations.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-2/60 px-4 py-5 text-sm text-muted">No quotations linked to this lead.</p>
      ) : (
        <ul className="divide-y divide-border">
          {quotations.map((quote) => {
            const cust = decisionBadge(quote.customerDecisionStatus);
            return (
              <li key={quote.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`${root}/quotations/${quote.id}`} className="font-semibold text-fg hover:text-accent">
                    {quote.quotationNumber} · v{quote.version} · {quote.status.replaceAll("_", " ")}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${cust.cls}`}>
                      {cust.label}
                    </span>
                    {quote.convertedWorkCode && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden /> {quote.convertedWorkCode}
                      </span>
                    )}
                    <span className="text-muted">Valid until {formatQuotationDate(quote.validUntil)}</span>
                  </div>
                </div>
                <span className="font-num text-sm font-bold text-fg tabular-nums">{formatPaise(quote.totals.grandTotalPaise)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
