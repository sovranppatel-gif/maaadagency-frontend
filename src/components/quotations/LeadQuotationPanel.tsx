"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, FilePlus2, FileText, Loader2, RotateCcw, ShieldCheck, X, XCircle } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { InlineQuotationActions } from "./InlineQuotationActions";
import { QuotationEditor } from "./QuotationEditor";
import {
  reopenLeadDeal,
  requestLeadDealClosure,
  reviewLeadDealClosure,
  type DealClosureReasonCategory,
} from "@/lib/api/leads";
import {
  customerRejectionLabel,
  formatPaise,
  formatQuotationDate,
  getQuotationsPage,
  getActiveSentQuotationVersion,
  getAcceptedQuotationVersion,
  QUOTATION_REJECTION_CATEGORIES,
  type CustomerDecisionStatus,
  type Quotation,
} from "@/lib/api/quotations";
import { advanceStateLabel, poStatusLabel, poStatusTone } from "@/lib/api/purchaseOrders";
import { useLiveSync } from "@/lib/live-sync";
import { formatDateTime } from "@/lib/format";
import type { Lead } from "@/lib/types";

function customerDecisionTone(status?: CustomerDecisionStatus) {
  const effective = status ?? "NOT_SENT";
  if (effective === "ACCEPTED") return "bg-success-soft text-success";
  if (effective === "REJECTED") return "bg-danger-soft text-danger";
  if (effective === "CHANGES_REQUESTED") return "bg-warning-soft text-warning";
  if (effective === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

function statusTone(status: Quotation["status"]) {
  if (status === "APPROVED" || status === "ACCEPTED") return "bg-success-soft text-success";
  if (status === "PENDING_APPROVAL" || status === "REVISION_REQUESTED") return "bg-warning-soft text-warning";
  if (status === "REJECTED" || status === "EXPIRED") return "bg-danger-soft text-danger";
  if (status === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

export function LeadQuotationPanel({
  leadId,
  audience,
  lead,
  refreshSignal = 0,
  onQuotationsChange,
  onLeadUpdated,
}: {
  leadId: string;
  audience: "admin" | "employee";
  lead?: Lead;
  refreshSignal?: number;
  onQuotationsChange?: (rows: Quotation[]) => void;
  onLeadUpdated?: (updatedLead?: Lead) => void;
}) {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [closureOpen, setClosureOpen] = useState(false);
  const [closureCategory, setClosureCategory] = useState<DealClosureReasonCategory>("Price too high");
  const [closureReason, setClosureReason] = useState("");
  const [closureQuoteId, setClosureQuoteId] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [closureWorking, setClosureWorking] = useState(false);
  const [closureMsg, setClosureMsg] = useState("");
  const [newQuoteOpen, setNewQuoteOpen] = useState(false);
  const [inlineNotice, setInlineNotice] = useState("");
  const onQuotationsChangeRef = useRef(onQuotationsChange);
  useEffect(() => {
    onQuotationsChangeRef.current = onQuotationsChange;
  }, [onQuotationsChange]);

  const isAdmin = audience === "admin";

  const refreshQuotations = useCallback(async () => {
    try {
      const result = await getQuotationsPage({ leadId, page: 1, limit: 20 });
      setQuotations(result.quotations);
      onQuotationsChangeRef.current?.(result.quotations);
      setError("");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not load quotations.");
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    let active = true;
    getQuotationsPage({ leadId, page: 1, limit: 20 })
      .then((result) => {
        if (!active) return;
        setQuotations(result.quotations);
        onQuotationsChangeRef.current?.(result.quotations);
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
  }, [leadId, refreshSignal]);

  useLiveSync(["quotations", "purchase-orders", "works", "leads"], () => {
    void refreshQuotations();
  });

  const handleQuotationUpdated = useCallback(
    (updated: Quotation, noticeMessage?: string) => {
      setQuotations((prev) => {
        const next = prev.map((q) => (q.id === updated.id ? updated : q));
        onQuotationsChangeRef.current?.(next);
        return next;
      });
      if (noticeMessage) setInlineNotice(noticeMessage);
      onLeadUpdated?.();
    },
    [onLeadUpdated]
  );

  const handleQuotationCreated = useCallback(
    (created: Quotation, noticeMessage?: string) => {
      setQuotations((prev) => {
        const next = [created, ...prev.filter((q) => q.id !== created.id)];
        onQuotationsChangeRef.current?.(next);
        return next;
      });
      if (noticeMessage) setInlineNotice(noticeMessage);
      onLeadUpdated?.();
    },
    [onLeadUpdated]
  );

  const handleRefreshAll = useCallback(() => {
    void refreshQuotations();
    onLeadUpdated?.();
  }, [refreshQuotations, onLeadUpdated]);

  const hasCustomerRejection = quotations.some(
    (q) => q.status === "REJECTED" && q.customerDecisionStatus === "REJECTED"
  );
  const effectiveDealStatus = lead?.dealStatus ?? "OPEN";
  const isClosedLost = effectiveDealStatus === "CLOSED_LOST";

  async function handleRequestClosure() {
    if (!lead || !closureReason.trim()) {
      setError("Provide details explaining why the deal should be closed.");
      return;
    }
    setClosureWorking(true);
    setError("");
    setClosureMsg("");
    try {
      const updated = await requestLeadDealClosure(lead.id, {
        quotationId: closureQuoteId || undefined,
        reasonCategory: closureCategory,
        reason: closureReason.trim(),
      });
      setClosureOpen(false);
      setClosureReason("");
      setClosureMsg("Deal closure request sent to Master Admin.");
      onLeadUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit deal closure request.");
    } finally {
      setClosureWorking(false);
    }
  }

  async function handleReviewClosure(action: "APPROVE" | "REJECT") {
    if (!lead) return;
    setClosureWorking(true);
    setError("");
    setClosureMsg("");
    try {
      const updated = await reviewLeadDealClosure(lead.id, { action, note: reviewNote.trim() });
      setReviewNote("");
      setClosureMsg(
        action === "APPROVE"
          ? "Deal marked Closed Lost cleanly."
          : "Closure rejected — employee notified to resume follow-up."
      );
      onLeadUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not review deal closure request.");
    } finally {
      setClosureWorking(false);
    }
  }

  async function handleReopenDeal() {
    if (!lead) return;
    setClosureWorking(true);
    setError("");
    setClosureMsg("");
    try {
      const updated = await reopenLeadDeal(lead.id);
      setClosureMsg("Deal reopened cleanly for active follow-ups and quotations.");
      onLeadUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reopen closed deal.");
    } finally {
      setClosureWorking(false);
    }
  }

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-control bg-surface-2 text-fg">
            <FileText className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-fg">Quotations</h3>
            <p className="text-xs text-muted">
              Track internal approvals, customer sending logs, customer responses, and work conversion.
            </p>
          </div>
        </div>
        {!isClosedLost && (
          <button
            type="button"
            onClick={() => setNewQuoteOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            {newQuoteOpen ? <X className="h-3.5 w-3.5" aria-hidden /> : <FilePlus2 className="h-3.5 w-3.5" aria-hidden />}
            {newQuoteOpen ? "Close New Quote" : "New quote"}
          </button>
        )}
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {error && (
          <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-xs font-semibold text-danger">
            {error}
          </p>
        )}
        {(closureMsg || inlineNotice) && (
          <p role="status" className="rounded-control border border-success/30 bg-success-soft p-3 text-xs font-semibold text-success">
            {inlineNotice || closureMsg}
          </p>
        )}

        {newQuoteOpen && !isClosedLost && (
          <div className="rounded-card border border-accent/30 bg-surface-2/40 p-4">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <p className="text-xs font-bold uppercase tracking-wide text-fg">
                Create Inline Quotation for {lead?.clientName || lead?.code || "Lead"}
              </p>
              <button
                type="button"
                onClick={() => setNewQuoteOpen(false)}
                className="text-xs font-semibold text-muted hover:text-fg"
              >
                Cancel
              </button>
            </div>
            <QuotationEditor
              audience={audience}
              initialLeadId={leadId}
              onSaved={(created) => {
                setNewQuoteOpen(false);
                handleQuotationCreated(created, `Quotation ${created.quotationNumber} saved.`);
              }}
              onCancel={() => setNewQuoteOpen(false)}
            />
          </div>
        )}

        {/* Deal Closure Status Banners */}
        {lead && isClosedLost && (
          <div className="rounded-card border border-danger/30 bg-danger-soft p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 text-danger">
                <p className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden />
                  Deal Closed Lost
                </p>
                {lead.dealClosureRequest?.reasonCategory && (
                  <p className="text-xs">
                    Reason: <strong>{lead.dealClosureRequest.reasonCategory}</strong> — {lead.dealClosureRequest.reason}
                  </p>
                )}
                {lead.dealClosureRequest?.reviewedByName && (
                  <p className="text-[11px] opacity-90">
                    Approved by {lead.dealClosureRequest.reviewedByName}
                    {lead.dealClosureRequest.reviewedAt ? ` on ${formatDateTime(lead.dealClosureRequest.reviewedAt)}` : ""}
                  </p>
                )}
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={closureWorking}
                  onClick={() => void handleReopenDeal()}
                  className="inline-flex items-center gap-1.5 rounded-control border border-danger/30 bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Reopen Deal
                </button>
              )}
            </div>
          </div>
        )}

        {lead && effectiveDealStatus === "CLOSURE_REQUESTED" && (
          <div className="rounded-card border border-warning/30 bg-warning-soft p-4 space-y-3">
            <div className="text-warning">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                Deal Closure Requested ({lead.dealClosureRequest?.reasonCategory || "Closure Review"})
              </p>
              <p className="mt-1 text-xs">
                Requested by {lead.dealClosureRequest?.requestedByName || "Sales Employee"}
                {lead.dealClosureRequest?.quotationNumber ? ` · Quote ${lead.dealClosureRequest.quotationNumber}` : ""}:{" "}
                {lead.dealClosureRequest?.reason}
              </p>
            </div>
            {isAdmin && (
              <div className="space-y-2 border-t border-warning/20 pt-3">
                <input
                  type="text"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional admin remark (shown to employee)…"
                  className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={closureWorking}
                    onClick={() => void handleReviewClosure("APPROVE")}
                    className="rounded-control bg-danger px-3 py-1.5 text-xs font-bold text-accent-fg hover:opacity-90 disabled:opacity-50"
                  >
                    Approve Deal Closure (Closed Lost)
                  </button>
                  <button
                    type="button"
                    disabled={closureWorking}
                    onClick={() => void handleReviewClosure("REJECT")}
                    className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2 disabled:opacity-50"
                  >
                    Reject Closure &amp; Request Follow-up
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quotations List */}
        {loading ? (
          <div className="h-16 animate-pulse rounded-control bg-surface-2" />
        ) : quotations.length === 0 ? (
          <p className="text-sm text-muted">
            No quotations linked to this lead yet. Check &ldquo;Customer requested a quotation&rdquo; in a follow-up above or click New quote.
          </p>
        ) : (
          <div className="space-y-2.5">
            {quotations.map((quote) => {
              const activeSentVersion = getActiveSentQuotationVersion(quote);
              const acceptedVersion = getAcceptedQuotationVersion(quote);
              const customerFacingVersion = acceptedVersion ?? activeSentVersion ?? quote;
              const effectiveDecision: CustomerDecisionStatus =
                acceptedVersion?.customerDecisionStatus ??
                activeSentVersion?.customerDecisionStatus ??
                quote.customerDecisionStatus ??
                "NOT_SENT";
              const pendingAdminVerification =
                acceptedVersion?.customerDecisionVerificationStatus === "PENDING_VERIFICATION";

              return (
                <div
                  key={quote.id}
                  className="rounded-card border border-border bg-surface-2/40 p-3.5 transition-colors hover:border-border-strong"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-num text-sm font-extrabold text-fg">
                          {quote.quotationNumber}
                        </span>
                        <span className="rounded-full bg-surface px-2 py-0.5 font-num text-[10px] font-bold text-muted">
                          v{customerFacingVersion.version}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusTone(customerFacingVersion.status)}`}>
                          {customerFacingVersion.status.replaceAll("_", " ")}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${customerDecisionTone(effectiveDecision)}`}>
                          Customer: {effectiveDecision.replaceAll("_", " ")}
                        </span>
                        {pendingAdminVerification && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning">
                            <ShieldCheck className="h-3 w-3" aria-hidden />
                            Pending Admin Verification
                          </span>
                        )}
                        {acceptedVersion && quote.commercialSummary && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${poStatusTone(quote.commercialSummary.poStatus)}`}>
                            {poStatusLabel(quote.commercialSummary.poStatus)}
                            {quote.commercialSummary.poNumber ? ` (${quote.commercialSummary.poNumber})` : ""}
                          </span>
                        )}
                        {customerFacingVersion.status === "REJECTED" && customerFacingVersion.customerDecisionStatus === "REJECTED" && (
                          <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger">
                            {customerFacingVersion.rejectionCategory
                              ? `Reason: ${customerRejectionLabel(customerFacingVersion.rejectionCategory)}`
                              : "Reason: Not Recorded"}
                          </span>
                        )}
                      </div>

                      {quote.title && (
                        <p className="text-sm font-semibold text-fg">{quote.title}</p>
                      )}

                      {(acceptedVersion || activeSentVersion) &&
                        customerFacingVersion.version !== quote.version && (
                        <p className="text-xs font-semibold text-info">
                          Version {customerFacingVersion.version} is {acceptedVersion ? "accepted" : "sent to the customer"}; version {quote.version} is currently {quote.status.toLowerCase().replaceAll("_", " ")}.
                        </p>
                      )}

                      <p className="text-xs text-muted">
                        Valid until {formatQuotationDate(customerFacingVersion.validUntil)}
                        {customerFacingVersion.sentAt ? ` · Sent via ${customerFacingVersion.sentMethod?.replaceAll("_", " ")} on ${formatDateTime(customerFacingVersion.sentAt)}` : ""}
                        {acceptedVersion?.convertedWorkCode ? ` · Work ${acceptedVersion.convertedWorkCode}` : quote.convertedWorkCode ? ` · Work ${quote.convertedWorkCode}` : ""}
                        {acceptedVersion && quote.commercialSummary ? ` · ${advanceStateLabel(quote.commercialSummary.advanceState)}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="font-num text-sm font-extrabold text-fg">
                        {formatPaise(customerFacingVersion.totals.grandTotalPaise)}
                      </span>
                    </div>
                  </div>

                  <InlineQuotationActions
                    quotation={quote}
                    lead={lead}
                    audience={audience}
                    siblingQuotations={quotations}
                    onQuotationUpdated={handleQuotationUpdated}
                    onQuotationCreated={handleQuotationCreated}
                    onRefreshAll={handleRefreshAll}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Employee / Admin Request Deal Closure Drawer */}
        {lead && effectiveDealStatus === "OPEN" && !isClosedLost && (
          <div className="border-t border-border pt-3">
            {!closureOpen ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  {hasCustomerRejection
                    ? "Customer rejected a quotation. Create a revised quotation or request deal closure."
                    : "Need to close this lead without conversion?"}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const rejectedQuote = quotations.find((q) => q.status === "REJECTED");
                    setClosureQuoteId(rejectedQuote?.id ?? "");
                    setClosureOpen(true);
                  }}
                  className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-danger transition-colors hover:bg-danger-soft"
                >
                  Request Deal Closure
                </button>
              </div>
            ) : (
              <div className="space-y-3 rounded-card border border-danger/30 bg-danger-soft/30 p-3.5">
                <p className="text-xs font-bold text-fg">Request Deal Closure (Master Admin approval required)</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-muted">
                    Rejection / closure reason
                    <select
                      value={closureCategory}
                      onChange={(e) => setClosureCategory(e.target.value as DealClosureReasonCategory)}
                      className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                    >
                      {QUOTATION_REJECTION_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  {quotations.length > 0 && (
                    <label className="text-xs font-semibold text-muted">
                      Related quotation
                      <select
                        value={closureQuoteId}
                        onChange={(e) => setClosureQuoteId(e.target.value)}
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                      >
                        <option value="">None / general lead closure</option>
                        {quotations.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.quotationNumber} v{q.version} ({q.status.replaceAll("_", " ")})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <label className="block text-xs font-semibold text-muted">
                  Closure remarks for Master Admin *
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={closureReason}
                    onChange={(e) => setClosureReason(e.target.value)}
                    placeholder="Summarize final customer conversation or reason for closing this lead..."
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                  />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={closureWorking}
                    onClick={() => setClosureOpen(false)}
                    className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={closureWorking}
                    onClick={() => void handleRequestClosure()}
                    className="inline-flex items-center gap-1.5 rounded-control bg-danger px-3 py-1.5 text-xs font-bold text-accent-fg hover:opacity-90 disabled:opacity-50"
                  >
                    {closureWorking && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    Submit Closure Request
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
