"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FilePlus2, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { EmployeePagination } from "@/components/employee/EmployeePagination";
import { EmptyState } from "@/components/master-admin/ui/EmptyState";
import { Pagination } from "@/components/master-admin/ui/Pagination";
import { useLiveRefreshKey } from "@/lib/live-sync";
import {
  formatPaise,
  formatQuotationDate,
  getQuotationSummary,
  getQuotationsPage,
  type Quotation,
  type QuotationStatus,
} from "@/lib/api/quotations";
import {
  advanceStateLabel,
  poStatusLabel,
  poStatusTone,
  type PurchaseOrderStatus,
} from "@/lib/api/purchaseOrders";

const statuses: Array<QuotationStatus | "All"> = [
  "All",
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "SENT",
  "ACCEPTED",
  "REVISION_REQUESTED",
  "REJECTED",
  "EXPIRED",
];

function statusTone(status: QuotationStatus) {
  if (status === "APPROVED" || status === "ACCEPTED") return "bg-success-soft text-success";
  if (status === "PENDING_APPROVAL" || status === "REVISION_REQUESTED") return "bg-warning-soft text-warning";
  if (status === "REJECTED" || status === "EXPIRED") return "bg-danger-soft text-danger";
  if (status === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

function decisionTone(status?: Quotation["customerDecisionStatus"]) {
  if (status === "ACCEPTED") return "bg-success-soft text-success";
  if (status === "REJECTED") return "bg-danger-soft text-danger";
  if (status === "CHANGES_REQUESTED") return "bg-warning-soft text-warning";
  if (status === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

function rowHref(audience: "admin" | "employee", quote: Quotation) {
  return `${audience === "admin" ? "/master-admin" : "/employee"}/quotations/${quote.id}`;
}

export function QuotationList({ audience }: { audience: "admin" | "employee" }) {
  const searchParams = useSearchParams();
  const isAdmin = audience === "admin";
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<QuotationStatus | "All">(() => {
    const value = searchParams.get("status");
    return value && statuses.includes(value as QuotationStatus) ? value as QuotationStatus : "All";
  });
  const [poStatus, setPoStatus] = useState<PurchaseOrderStatus | "AWAITING_VERIFICATION" | "All">(() => {
    const value = searchParams.get("poStatus");
    const valid = [
      "PENDING",
      "AWAITING_VERIFICATION",
      "RECEIVED",
      "UNDER_VERIFICATION",
      "VERIFIED",
      "CHANGES_REQUIRED",
      "NOT_REQUIRED",
    ];
    return value && valid.includes(value) ? (value as PurchaseOrderStatus | "AWAITING_VERIFICATION") : "All";
  });
  const awaitingWorkAssignment = isAdmin && searchParams.get("awaitingWorkAssignment") === "true";
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [expiringSoon, setExpiringSoon] = useState(0);
  const [expired, setExpired] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const pageSize = 20;
  const liveKey = useLiveRefreshKey(["quotations", "purchase-orders", "works", "leads"]);
  useEffect(() => {
    let active = true;
    Promise.all([
      getQuotationsPage({
        page,
        limit: pageSize,
        search: search.trim(),
        status: expiringOnly ? "SENT" : status,
        poStatus: poStatus === "All" ? undefined : poStatus,
        expiringOnly: expiringOnly ? "true" : undefined,
        awaitingWorkAssignment: awaitingWorkAssignment ? "true" : undefined,
      }),
      getQuotationSummary(),
    ])
      .then(([result, summary]) => {
        if (!active) return;
        setQuotations(result.quotations);
        setTotal(result.meta.total);
        setTotalPages(result.meta.totalPages);
        setExpiringSoon(summary.expiringSoon);
        setExpired(summary.expired);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load quotations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, status, poStatus, expiringOnly, awaitingWorkAssignment, liveKey]);

  function changeFilter(update: () => void) {
    setPage(1);
    setLoading(true);
    update();
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">
            {awaitingWorkAssignment
              ? "Accepted quotations awaiting work assignment."
              : "Search, review, send, and track quotation versions independently of lead and work status."}
          </p>
        </div>
        <Link
          href={`${isAdmin ? "/master-admin" : "/employee"}/quotations/new`}
          className="inline-flex items-center justify-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden /> New quotation
        </Link>
      </section>

      {(expiringSoon > 0 || expired > 0) && (
        <section className="flex flex-col gap-3 rounded-card border border-warning/30 bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-warning">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div className="text-sm">
              <p className="font-bold">Quotation expiry reminder</p>
              <p className="mt-0.5 text-xs opacity-90">
                {expiringSoon} sent quote(s) expire in the next 7 days · {expired} sent quote(s) are past their validity date.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => changeFilter(() => setExpiringOnly((value) => !value))}
            className="shrink-0 rounded-control border border-warning/40 bg-surface px-3 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
          >
            {expiringOnly ? "Show all quotes" : "Show expiring"}
          </button>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-control border border-border bg-surface-2 px-3 py-2 sm:min-w-56">
          <Search className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
          <input
            value={search}
            onChange={(event) => changeFilter(() => setSearch(event.target.value))}
            placeholder="Search number, title, client, or lead…"
            aria-label="Search quotations"
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-subtle"
          />
        </label>
        <select
          value={status}
          onChange={(event) => changeFilter(() => setStatus(event.target.value as QuotationStatus | "All"))}
          aria-label="Filter quotations by status"
          disabled={expiringOnly}
          className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg disabled:bg-surface-2"
        >
          {statuses.map((item) => (
            <option key={item} value={item}>
              {item === "All" ? "All statuses" : item.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <select
          value={poStatus}
          onChange={(event) =>
            changeFilter(() =>
              setPoStatus(event.target.value as PurchaseOrderStatus | "AWAITING_VERIFICATION" | "All")
            )
          }
          aria-label="Filter quotations by Purchase Order status"
          className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
        >
          <option value="All">All PO states</option>
          <option value="PENDING">PO Pending</option>
          <option value="AWAITING_VERIFICATION">PO Awaiting Verification</option>
          <option value="VERIFIED">PO Verified</option>
          <option value="CHANGES_REQUIRED">PO Changes Required</option>
          <option value="NOT_REQUIRED">PO Not Required</option>
        </select>
      </section>

      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <section className="overflow-hidden rounded-card border border-border bg-surface">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-16 animate-pulse rounded-control bg-surface-2" />
            ))}
          </div>
        ) : quotations.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No quotations found"
            description="Create a draft from an existing lead or client, or adjust the filters."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Quotation</th>
                    <th className="px-4 py-3 font-semibold">Client / Lead</th>
                    {isAdmin && <th className="px-4 py-3 font-semibold">Owner</th>}
                    <th className="px-4 py-3 font-semibold">Version</th>
                    <th className="px-4 py-3 font-semibold">Approval / Customer</th>
                    <th className="px-4 py-3 font-semibold">Valid until</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {quotations.map((quote) => {
                    const pendingVerify =
                      quote.status === "ACCEPTED" &&
                      quote.customerDecisionVerificationStatus === "PENDING_VERIFICATION";
                    return (
                      <tr key={quote.id} className="transition-colors hover:bg-surface-2/40">
                        <td className="px-4 py-3">
                          <Link href={rowHref(audience, quote)} className="font-num font-bold text-fg hover:text-accent">
                            {quote.quotationNumber}
                          </Link>
                          {quote.title && <p className="mt-0.5 max-w-xs truncate text-xs text-muted">{quote.title}</p>}
                          {quote.convertedWorkCode && (
                            <p className="mt-0.5 text-[11px] font-semibold text-success">
                              Work {quote.convertedWorkCode}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={rowHref(audience, quote)}
                            className="block font-semibold text-fg hover:text-accent"
                          >
                            {quote.clientDetails.company || quote.clientDetails.name}
                          </Link>
                          {quote.leadCode && <span className="font-num text-xs text-muted">{quote.leadCode}</span>}
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-xs text-muted">
                            {quote.preparedByName || "—"}
                          </td>
                        )}
                        <td className="px-4 py-3 font-num text-xs font-semibold text-muted">v{quote.version}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusTone(quote.status)}`}>
                              {quote.status.replaceAll("_", " ")}
                            </span>
                            {quote.customerDecisionStatus && quote.customerDecisionStatus !== "NOT_SENT" && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${decisionTone(quote.customerDecisionStatus)}`}
                              >
                                {quote.customerDecisionStatus.replaceAll("_", " ")}
                              </span>
                            )}
                            {pendingVerify && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning">
                                <ShieldCheck className="h-3 w-3" aria-hidden /> Verify
                              </span>
                            )}
                            {quote.commercialSummary && (
                              <span
                                title={
                                  quote.commercialSummary.poNumber
                                    ? `PO ${quote.commercialSummary.poNumber} · ${advanceStateLabel(quote.commercialSummary.advanceState)}`
                                    : advanceStateLabel(quote.commercialSummary.advanceState)
                                }
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${poStatusTone(quote.commercialSummary.poStatus)}`}
                              >
                                {poStatusLabel(quote.commercialSummary.poStatus)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-num text-xs text-muted">
                          {formatQuotationDate(quote.validUntil)}
                        </td>
                        <td className="px-4 py-3 text-right font-num font-bold text-fg">
                          {formatPaise(quote.totals.grandTotalPaise)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {isAdmin ? (
              <div className="px-4 pb-4">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  totalItems={total}
                  pageSize={pageSize}
                  onChange={(next) => {
                    setLoading(true);
                    setPage(next);
                  }}
                />
              </div>
            ) : totalPages > 1 ? (
              <EmployeePagination
                page={page}
                totalPages={totalPages}
                onChange={(next) => {
                  setLoading(true);
                  setPage(next);
                }}
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
