"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Clock3, FileText, Loader2, MessageSquarePlus, Save, Send } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { ConfirmDialog } from "@/components/master-admin/ui/ConfirmDialog";
import { HistoricalFollowUpsList } from "@/components/leads/HistoricalFollowUpsList";
import {
  buildQuotationDraftPayload,
  buildQuotationFormState,
  QuotationFormFields,
  type QuotationFormState,
} from "@/components/quotations/QuotationFormFields";
import { ApiError } from "@/lib/http";
import {
  getQuotationCatalog,
  type Quotation,
  type QuotationCatalogService,
} from "@/lib/api/quotations";
import type { Lead } from "@/lib/types";
import {
  CALL_RESPONSE_OPTIONS,
  callResponseLabel,
  createLeadFollowUp,
  createLeadFollowUpWithQuotation,
  getLeadFollowUps,
  type CallResponse,
  type FollowUpCommunicationType,
  type FollowUpInterestLevel,
  type FollowUpInput,
  type FollowUpPageMeta,
  type LeadFollowUp,
} from "@/lib/api/followUps";
import { formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";

const communicationTypes: FollowUpCommunicationType[] = ["Call", "WhatsApp", "Meeting", "Email"];
const interestLevels: FollowUpInterestLevel[] = ["Interested", "Not Interested", "Neutral", "Unsure"];

export interface EmployeeFollowUpSummaryState {
  attempts: number;
  maxAttempts: number;
  reviewRequired: boolean;
  closed: boolean;
  nextFollowUpAt?: string;
  lastCallResponse?: CallResponse;
  lastInterestLevel?: FollowUpInterestLevel;
  quotationRequired?: boolean;
}

const fieldInputClass =
  "mt-1.5 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm font-normal text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

export function EmployeeLeadFollowUpPanel({
  leadId,
  lead,
  quotations = [],
  onStateChange,
  onQuotationSaved,
  onLeadUpdated,
}: {
  leadId: string;
  lead?: Lead;
  quotations?: Quotation[];
  onStateChange?: (summary: EmployeeFollowUpSummaryState) => void;
  onQuotationSaved?: (quotation: Quotation) => void;
  onLeadUpdated?: () => void;
}) {
  const [followUps, setFollowUps] = useState<LeadFollowUp[]>([]);
  const [meta, setMeta] = useState<FollowUpPageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<"followup" | "draft" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedQuotationLink, setSavedQuotationLink] = useState<{ id: string; number: string; status: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const idempotencyKey = useRef<string | null>(null);
  const onStateChangeRef = useRef(onStateChange);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [communicationType, setCommunicationType] = useState<FollowUpCommunicationType>("Call");
  const [callResponse, setCallResponse] = useState<CallResponse>("NOT_PICKED");
  const [contactedAt, setContactedAt] = useState("");
  const [customerResponse, setCustomerResponse] = useState("");
  const [discussionNotes, setDiscussionNotes] = useState("");
  const [nextFollowUpAt, setNextFollowUpAt] = useState("");
  const [interestLevel, setInterestLevel] = useState<FollowUpInterestLevel>("Unsure");
  const [quotationRequired, setQuotationRequired] = useState(false);
  const [employeeRemarks, setEmployeeRemarks] = useState("");

  const activeDrafts = useMemo(
    () => quotations.filter((q) => q.status === "DRAFT" || q.status === "REVISION_REQUESTED"),
    [quotations]
  );
  const [catalogServices, setCatalogServices] = useState<QuotationCatalogService[]>([]);
  const [selectedDraftId, setSelectedDraftId] = useState<string>("");
  const [quotationForm, setQuotationForm] = useState<QuotationFormState | null>(null);
  const [quoteDirty, setQuoteDirty] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [savedPartialFollowUpId, setSavedPartialFollowUpId] = useState<string>("");

  useEffect(() => {
    if (!quotationRequired || catalogServices.length > 0) return;
    let active = true;
    getQuotationCatalog()
      .then((items) => {
        if (active) setCatalogServices(items);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [quotationRequired, catalogServices.length]);

  function initInlineQuotation(targetDraftId: string) {
    const draft = targetDraftId ? activeDrafts.find((d) => d.id === targetDraftId) : undefined;
    setSelectedDraftId(draft ? draft.id : "");
    setQuotationForm(
      buildQuotationFormState({
        initialQuotation: draft ?? null,
        defaultTitle: lead ? `${lead.requirement || lead.service} Quotation` : "",
        defaultServiceName: lead?.service,
        defaultScope: lead?.description || "",
        services: catalogServices,
      })
    );
    setQuoteDirty(false);
  }

  function handleToggleQuotationRequired(checked: boolean) {
    if (checked) {
      setQuotationRequired(true);
      if (!quotationForm) {
        const defaultDraftId = activeDrafts[0]?.id ?? "";
        initInlineQuotation(defaultDraftId);
      }
      return;
    }
    if (quoteDirty && quotationForm) {
      setDiscardConfirmOpen(true);
      return;
    }
    setQuotationRequired(false);
    setQuotationForm(null);
    setSelectedDraftId("");
    setSavedPartialFollowUpId("");
  }

  function resetFollowUpFields() {
    setCallResponse("NOT_PICKED");
    setCustomerResponse("");
    setDiscussionNotes("");
    setNextFollowUpAt("");
    setQuotationRequired(false);
    setEmployeeRemarks("");
    setContactedAt("");
    setQuotationForm(null);
    setSelectedDraftId("");
    setQuoteDirty(false);
    setSavedPartialFollowUpId("");
  }

  useEffect(() => {
    const onUpdated = () => setRefreshKey((n) => n + 1);
    window.addEventListener("crm-lead-followups-updated", onUpdated);
    return () => window.removeEventListener("crm-lead-followups-updated", onUpdated);
  }, []);

  useLiveSync(["follow-ups", "leads", "quotations"], () => {
    setRefreshKey((n) => n + 1);
  });

  useEffect(() => {
    let active = true;
    getLeadFollowUps(leadId)
      .then(({ followUps: result, meta: pageMeta }) => {
        if (!active) return;
        setFollowUps(result);
        setMeta(pageMeta);
        setError("");
        const latest = result[result.length - 1];
        onStateChangeRef.current?.({
          attempts: pageMeta?.attempts ?? result.length,
          maxAttempts: pageMeta?.maxAttempts ?? 4,
          reviewRequired: Boolean(pageMeta?.reviewRequired),
          closed: Boolean(pageMeta?.closed),
          nextFollowUpAt: latest?.nextFollowUpAt,
          lastCallResponse: latest?.callResponse,
          lastInterestLevel: latest?.interestLevel,
          quotationRequired: result.some((item) => item.quotationRequired),
        });
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load follow-up history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId, refreshKey]);

  async function submitFollowUp(mode: "followup" | "draft" | "submit") {
    if (submitting) return;
    setError("");
    setNotice("");
    setSavedQuotationLink(null);

    if (!savedPartialFollowUpId) {
      const contactDate = new Date(contactedAt);
      if (!contactedAt || Number.isNaN(contactDate.getTime()) || contactDate.getTime() > Date.now()) {
        setError("Enter a valid contact date and time that is not in the future.");
        return;
      }
      const nextDate = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
      if (nextDate && (Number.isNaN(nextDate.getTime()) || nextDate <= contactDate)) {
        setError("The next follow-up must be scheduled after the contact date and time.");
        return;
      }
      if (!discussionNotes.trim()) {
        setError("Enter discussion notes for this follow-up.");
        return;
      }
    }

    const withQuotation = quotationRequired && mode !== "followup";
    let quotationPayload: ReturnType<typeof buildQuotationDraftPayload>["payload"] = null;
    if (withQuotation) {
      if (!quotationForm) {
        setError("Fill in the inline quotation details below.");
        return;
      }
      const built = buildQuotationDraftPayload(quotationForm, { requireTitle: true });
      if (!built.payload) {
        setError(built.error);
        return;
      }
      quotationPayload = built.payload;
    }

    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;
    setSubmitting(mode);

    const contactIso = contactedAt ? new Date(contactedAt).toISOString() : new Date().toISOString();
    const nextIso = nextFollowUpAt ? new Date(nextFollowUpAt).toISOString() : undefined;
    const input: FollowUpInput = {
      communicationType,
      callResponse,
      contactedAt: contactIso,
      customerResponse,
      discussionNotes: discussionNotes.trim() || "Quotation follow-up recovery",
      nextFollowUpAt: nextIso,
      interestLevel,
      quotationRequired,
      employeeRemarks,
    };

    try {
      if (withQuotation && quotationPayload) {
        const result = await createLeadFollowUpWithQuotation(
          leadId,
          {
            ...(savedPartialFollowUpId ? { existingFollowUpId: savedPartialFollowUpId } : {}),
            followUp: input,
            quotation: {
              ...quotationPayload,
              ...(selectedDraftId ? { draftId: selectedDraftId } : {}),
              submitForApproval: mode === "submit",
            },
          },
          key
        );
        idempotencyKey.current = null;
        setNotice(
          mode === "submit"
            ? `Saved follow-up attempt ${result.followUp.attemptNumber} and submitted quotation ${result.quotation.quotationNumber} for Master Admin approval.`
            : `Saved follow-up attempt ${result.followUp.attemptNumber} and quotation draft ${result.quotation.quotationNumber}.`
        );
        setSavedQuotationLink({
          id: result.quotation.id,
          number: result.quotation.quotationNumber,
          status: result.quotation.status,
        });
        resetFollowUpFields();
        setRefreshKey((value) => value + 1);
        onQuotationSaved?.(result.quotation);
        onLeadUpdated?.();
      } else {
        const saved = await createLeadFollowUp(leadId, input, key);
        idempotencyKey.current = null;
        setNotice(`Saved as follow-up attempt ${saved.attemptNumber}.`);
        resetFollowUpFields();
        setRefreshKey((value) => value + 1);
        onLeadUpdated?.();
      }
    } catch (reason) {
      if (reason instanceof ApiError) {
        const details = reason.details as { partialFollowUpId?: string } | undefined;
        if (details?.partialFollowUpId && !savedPartialFollowUpId) {
          setSavedPartialFollowUpId(details.partialFollowUpId);
          idempotencyKey.current = null;
          setRefreshKey((value) => value + 1);
          setError(
            `${reason.message} Your follow-up attempt was saved cleanly — fix the quotation details below and retry without duplicating the follow-up.`
          );
          return;
        }
      }
      setError(reason instanceof Error ? reason.message : "Could not save this follow-up. Retry safely; duplicate submissions are protected.");
    } finally {
      setSubmitting(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitFollowUp(quotationRequired ? "submit" : "followup");
  }

  const isClosed = Boolean(meta?.closed) || lead?.dealStatus === "CLOSED_LOST";
  const needsReview = Boolean(meta?.reviewRequired);
  const attempts = meta?.attempts ?? followUps.length;
  const maxAttempts = meta?.maxAttempts ?? 4;
  const latestFollowUp = followUps[followUps.length - 1];
  const scheduledNext = latestFollowUp?.nextFollowUpAt;
  const isOverdue = Boolean(scheduledNext && !isClosed && nowMs !== null && new Date(scheduledNext).getTime() <= nowMs);

  return (
    <div id="follow-ups" className="scroll-mt-20">
      <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-fg">Call Follow-ups</h2>
          <p className="mt-0.5 text-xs text-muted">
            Contact dates are employee-reported. Imported Excel calls remain read-only below and do not count toward live attempts.
          </p>
        </div>
        <span className="rounded-full border border-border bg-surface-2 px-3 py-1 font-num text-xs font-bold text-fg tabular-nums">
          {attempts} / {maxAttempts} attempts
        </span>
      </div>

      {/* Follow-up Summary Strip */}
      {!loading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Attempts Used / Allowed</p>
            <p className="mt-1 font-num text-sm font-bold text-fg tabular-nums">
              {attempts} of {maxAttempts}
            </p>
          </div>
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Last Call Response</p>
            <p className="mt-1 text-sm font-bold text-fg">
              {latestFollowUp?.callResponse ? callResponseLabel(latestFollowUp.callResponse) : "None recorded"}
            </p>
          </div>
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Next Scheduled Follow-up</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-fg">
                {scheduledNext ? formatDateTime(scheduledNext) : "Not scheduled"}
              </p>
              {isOverdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold uppercase text-danger">
                  <Clock3 className="h-3 w-3" aria-hidden /> Overdue
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {needsReview && (
        <p role="status" className="rounded-control border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
          The attempt limit ({maxAttempts}) has been reached. Further follow-ups require Master Admin authorization.
        </p>
      )}
      {isClosed && (
        <p role="status" className="rounded-control border border-border bg-surface-2 p-3 text-sm text-muted">
          The follow-up sequence has been closed by Admin.
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading follow-up history…
        </div>
      ) : followUps.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-2/60 px-4 py-5 text-sm text-muted">
          No live follow-ups have been recorded for this lead yet.
        </p>
      ) : (
        <ol className="space-y-3">
          {[...followUps].reverse().map((followUp) => (
            <li key={followUp.id} className="rounded-control border border-border bg-surface-2/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-fg">
                    Attempt {followUp.attemptNumber} · {followUp.communicationType}
                  </p>
                  {followUp.callResponse && (
                    <span className="rounded-full bg-info-soft px-2.5 py-0.5 text-[11px] font-bold text-info">
                      {callResponseLabel(followUp.callResponse)}
                    </span>
                  )}
                </div>
                <p className="font-num text-xs text-muted">{formatDateTime(followUp.contactedAt)}</p>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-fg">{followUp.discussionNotes}</p>
              {followUp.customerResponse && (
                <p className="mt-2 text-sm text-muted">
                  <span className="font-semibold text-fg">Customer response:</span> {followUp.customerResponse}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
                <span>Interest: <strong className="text-fg">{followUp.interestLevel}</strong></span>
                {followUp.nextFollowUpAt && (
                  <span className={cn(
                    "inline-flex items-center gap-1",
                    nowMs !== null && new Date(followUp.nextFollowUpAt).getTime() <= nowMs && "font-semibold text-danger"
                  )}>
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden /> Next: {formatDateTime(followUp.nextFollowUpAt)}
                  </span>
                )}
                {followUp.quotationRequired && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Quotation requested
                    {followUp.quotationId && followUp.quotationNumber && (
                      <Link
                        href={`/employee/quotations/${followUp.quotationId}`}
                        className="rounded-full border border-success/30 bg-success-soft px-2 py-0.5 text-[11px] font-bold text-success hover:underline"
                      >
                        {followUp.quotationNumber}
                      </Link>
                    )}
                  </span>
                )}
              </div>
              {followUp.employeeRemarks && (
                <p className="mt-2 text-xs text-muted">Employee remarks: {followUp.employeeRemarks}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {!loading && <HistoricalFollowUpsList items={meta?.historicalFollowUps} />}

      {!loading && !isClosed && !needsReview && (
        <form onSubmit={submit} className="space-y-4 border-t border-border pt-5">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-accent" aria-hidden />
            <h3 className="text-sm font-bold text-fg">Record a follow-up</h3>
          </div>
          <p className="text-xs text-muted">
            Records a completed contact attempt. Scheduling a future date here sets a reminder and does not count as an extra call.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted">
              Communication type
              <select
                value={communicationType}
                onChange={(event) => setCommunicationType(event.target.value as FollowUpCommunicationType)}
                className={fieldInputClass}
              >
                {communicationTypes.map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Call response
              <select
                required
                value={callResponse}
                onChange={(event) => setCallResponse(event.target.value as CallResponse)}
                className={fieldInputClass}
              >
                {CALL_RESPONSE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Contact date and time *
              <input
                required
                type="datetime-local"
                value={contactedAt}
                onChange={(event) => setContactedAt(event.target.value)}
                className={fieldInputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Discussion notes *
              <textarea
                required
                minLength={1}
                maxLength={5000}
                rows={3}
                value={discussionNotes}
                onChange={(event) => setDiscussionNotes(event.target.value)}
                placeholder="Summarize what was discussed with the customer..."
                className={fieldInputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Customer response
              <textarea
                maxLength={3000}
                rows={2}
                value={customerResponse}
                onChange={(event) => setCustomerResponse(event.target.value)}
                placeholder="Optional customer reply or feedback"
                className={fieldInputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Interest level
              <select
                value={interestLevel}
                onChange={(event) => setInterestLevel(event.target.value as FollowUpInterestLevel)}
                className={fieldInputClass}
              >
                {interestLevels.map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Next follow-up date and time
              <input
                type="datetime-local"
                value={nextFollowUpAt}
                onChange={(event) => setNextFollowUpAt(event.target.value)}
                className={fieldInputClass}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-fg sm:col-span-2">
              <input
                type="checkbox"
                checked={quotationRequired}
                onChange={(event) => handleToggleQuotationRequired(event.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Customer requested a quotation
            </label>

            {quotationRequired && quotationForm && (
              <div className="space-y-4 rounded-card border border-accent/25 bg-surface-2/40 p-4 sm:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-fg">
                      <FileText className="h-4 w-4 text-accent" aria-hidden />
                      Inline quotation preparation
                    </h4>
                    <p className="mt-0.5 text-xs text-muted">
                      Create or update a quotation right here and submit it to Master Admin for internal approval.
                    </p>
                  </div>
                </div>

                {activeDrafts.length > 0 && (
                  <div className="rounded-control border border-info/30 bg-info-soft p-3 text-xs text-info">
                    <p className="font-bold">Existing editable quotation found on this lead</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {activeDrafts.map((draft) => (
                        <button
                          key={draft.id}
                          type="button"
                          onClick={() => initInlineQuotation(draft.id)}
                          className={`rounded-control border px-2.5 py-1.5 font-bold transition-colors ${
                            selectedDraftId === draft.id
                              ? "border-accent bg-accent text-accent-fg"
                              : "border-info/30 bg-surface text-fg hover:bg-surface-2"
                          }`}
                        >
                          Continue {draft.quotationNumber} (v{draft.version})
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => initInlineQuotation("")}
                        className={`rounded-control border px-2.5 py-1.5 font-bold transition-colors ${
                          selectedDraftId === ""
                            ? "border-accent bg-accent text-accent-fg"
                            : "border-info/30 bg-surface text-fg hover:bg-surface-2"
                        }`}
                      >
                        Start new quotation
                      </button>
                    </div>
                  </div>
                )}

                {savedPartialFollowUpId && (
                  <div role="status" className="rounded-control border border-warning/30 bg-warning-soft p-3 text-xs font-semibold text-warning">
                    Follow-up attempt saved cleanly (ID locked). Fix the quotation fields below and click Retry Quotation — your follow-up will not be duplicated.
                  </div>
                )}

                <QuotationFormFields
                  compact
                  value={quotationForm}
                  onChange={(next) => {
                    setQuotationForm(next);
                    setQuoteDirty(true);
                  }}
                  services={catalogServices}
                  isEmployee
                />
              </div>
            )}

            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Employee remarks
              <textarea
                maxLength={2000}
                rows={2}
                value={employeeRemarks}
                onChange={(event) => setEmployeeRemarks(event.target.value)}
                className={fieldInputClass}
              />
            </label>
          </div>

          {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          {notice && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-success/30 bg-success-soft p-3 text-sm text-success">
              <span>{notice}</span>
              {savedQuotationLink && (
                <Link
                  href={`/employee/quotations/${savedQuotationLink.id}`}
                  className="rounded-control bg-success px-3 py-1 text-xs font-bold text-accent-fg hover:opacity-90"
                >
                  Open {savedQuotationLink.number} →
                </Link>
              )}
            </div>
          )}

          {quotationRequired ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={submitting !== null}
                className="inline-flex items-center justify-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {submitting === "submit" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                {savedPartialFollowUpId ? "Retry & Submit Quotation" : "Save Follow-up & Submit Quotation"}
              </button>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void submitFollowUp("draft")}
                className="inline-flex items-center justify-center gap-2 rounded-control border border-border bg-surface px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-60"
              >
                {submitting === "draft" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
                {savedPartialFollowUpId ? "Retry & Save Draft" : "Save Follow-up & Save Quotation Draft"}
              </button>
              {!savedPartialFollowUpId && (
                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => void submitFollowUp("followup")}
                  className="inline-flex items-center justify-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2.5 text-xs font-bold text-muted transition-colors hover:text-fg disabled:opacity-60"
                >
                  {submitting === "followup" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  Save Follow-up Only
                </button>
              )}
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting !== null}
              className="inline-flex items-center justify-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {submitting === "followup" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Save follow-up
            </button>
          )}
        </form>
      )}

      <ConfirmDialog
        open={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        onConfirm={() => {
          setQuotationRequired(false);
          setQuotationForm(null);
          setSelectedDraftId("");
          setQuoteDirty(false);
        }}
        title="Discard unsaved inline quotation?"
        description="Unchecking this box will clear the quotation fields you typed here. Any quotations already saved on this lead remain untouched."
        confirmLabel="Discard & collapse"
        destructive={false}
      />
      {!loading && (isClosed || needsReview) && error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">{error}</p>
      )}
      </Card>
    </div>
  );
}
