"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Eye,
  FileText,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { QuotationEditor } from "./QuotationEditor";
import { ConvertToWorkModal } from "./ConvertToWorkModal";
import { CustomerResponseModal } from "./CustomerResponseModal";
import { sendQuotationViaEmail } from "@/lib/api/communications";
import {
  createLeadFollowUp,
  type FollowUpCommunicationType,
  type FollowUpInterestLevel,
} from "@/lib/api/followUps";
import {
  customerRejectionLabel,
  formatPaise,
  formatQuotationDate,
  getQuotationPdf,
  getActiveSentQuotationVersion,
  getAcceptedQuotationVersion,
  recordQuotationSent,
  startQuotationRevision,
  submitQuotation,
  type Quotation,
} from "@/lib/api/quotations";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Lead } from "@/lib/types";

type ActiveInlinePanel =
  | null
  | "view"
  | "edit"
  | "submit_confirm"
  | "email"
  | "record_sent"
  | "followup";

const SENT_METHOD_OPTIONS: Array<{ value: NonNullable<Quotation["sentMethod"]>; label: string }> = [
  { value: "EMAIL", label: "Email" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "IN_PERSON", label: "In Person" },
  { value: "OTHER", label: "Other" },
];

function defaultFollowUpInput(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, "0");
  const d = String(tomorrow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}T11:00`;
}

function normalizeWhatsAppPhone(raw?: string): string {
  const digits = String(raw || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function buildIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function canOpenApprovedPdf(quote: Pick<Quotation, "status" | "approvalStatus">): boolean {
  return (
    quote.approvalStatus === "APPROVED" &&
    ["APPROVED", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"].includes(quote.status)
  );
}

interface TimelineStep {
  key: string;
  label: string;
  state: "done" | "active" | "pending" | "rejected";
}

function buildLifecycleSteps(quote: Quotation): TimelineStep[] {
  const acceptedVersion = getAcceptedQuotationVersion(quote);
  const status = acceptedVersion
    ? "ACCEPTED"
    : getActiveSentQuotationVersion(quote)
      ? "SENT"
      : quote.status;
  const isVerified =
    (acceptedVersion ?? quote).customerDecisionVerificationStatus === "VERIFIED";
  const hasWork = Boolean(
    acceptedVersion?.convertedWorkId ||
    acceptedVersion?.convertedWorkSummary ||
    acceptedVersion?.convertedWorkCode ||
    quote.convertedWorkId ||
    quote.convertedWorkSummary ||
    quote.convertedWorkCode
  );
  const approvalRejected = status === "REJECTED" && quote.rejectionType === "APPROVAL";
  const customerRejected = status === "REJECTED" && quote.customerDecisionStatus === "REJECTED";
  const changesRequested = status === "REJECTED" && quote.customerDecisionStatus === "CHANGES_REQUESTED";

  const draftDone = status !== "DRAFT";
  const approvedDone =
    ["APPROVED", "SENT", "ACCEPTED"].includes(status) ||
    (status === "REJECTED" && quote.approvalStatus === "APPROVED") ||
    status === "EXPIRED";
  const sentDone = ["SENT", "ACCEPTED"].includes(status) || customerRejected || changesRequested;
  const acceptedDone = status === "ACCEPTED";

  return [
    {
      key: "draft",
      label: "Draft",
      state: status === "DRAFT" || status === "REVISION_REQUESTED" ? "active" : draftDone ? "done" : "pending",
    },
    {
      key: "submitted",
      label: "Submitted",
      state:
        status === "PENDING_APPROVAL"
          ? "active"
          : approvalRejected
            ? "rejected"
            : approvedDone
              ? "done"
              : "pending",
    },
    {
      key: "approved",
      label: approvalRejected ? "Approval Rejected" : "Approved",
      state: approvalRejected ? "rejected" : approvedDone ? "done" : "pending",
    },
    {
      key: "sent",
      label: "Sent",
      state: sentDone ? "done" : status === "APPROVED" ? "active" : "pending",
    },
    {
      key: "decision",
      label: customerRejected
        ? "Customer Rejected"
        : changesRequested
          ? "Changes Requested"
          : "Customer Accepted",
      state: customerRejected || changesRequested ? "rejected" : acceptedDone ? "done" : status === "SENT" ? "active" : "pending",
    },
    {
      key: "verified",
      label: "Verified",
      state: isVerified
        ? "done"
        : acceptedDone
          ? "active"
          : "pending",
    },
    {
      key: "work",
      label: "Work Assigned",
      state: hasWork ? "done" : isVerified ? "active" : "pending",
    },
  ];
}

function stepBadgeClasses(state: TimelineStep["state"]): string {
  if (state === "done") return "border-success/40 bg-success-soft text-success";
  if (state === "active") return "border-accent/50 bg-accent-soft text-accent";
  if (state === "rejected") return "border-danger/40 bg-danger-soft text-danger";
  return "border-border bg-surface text-muted";
}

export function InlineQuotationActions({
  quotation,
  lead,
  audience,
  siblingQuotations,
  onQuotationUpdated,
  onQuotationCreated,
  onRefreshAll,
}: {
  quotation: Quotation;
  lead?: Lead;
  audience: "admin" | "employee";
  siblingQuotations: Quotation[];
  onQuotationUpdated: (updated: Quotation, noticeMessage?: string) => void;
  onQuotationCreated?: (created: Quotation, noticeMessage?: string) => void;
  onRefreshAll: () => void;
}) {
  const isAdmin = audience === "admin";
  const quoteDetailHref = isAdmin
    ? `/master-admin/quotations/${quotation.id}`
    : `/employee/quotations/${quotation.id}`;
  const isEditable = quotation.status === "DRAFT" || quotation.status === "REVISION_REQUESTED";
  const allowPdf = canOpenApprovedPdf(quotation);
  const activeSentVersion = getActiveSentQuotationVersion(quotation);
  const acceptedVersion = getAcceptedQuotationVersion(quotation);
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNowMs(Date.now()), 0);
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);
  const isExpiredByDate =
    quotation.status === "EXPIRED" ||
    (nowMs !== null && quotation.validUntil ? new Date(quotation.validUntil).getTime() < nowMs : false);

  const submittedTimestamp = useMemo(() => {
    if (quotation.submittedAt) return quotation.submittedAt;
    const entry = [...(quotation.history ?? [])]
      .reverse()
      .find((item) => item.action === "submitted_for_approval");
    return entry?.at;
  }, [quotation.history, quotation.submittedAt]);

  const adminRemarks = quotation.revisionReason || (quotation.rejectionType === "APPROVAL" ? quotation.rejectionReason : "");

  const hasHigherVersion = useMemo(
    () =>
      siblingQuotations.some(
        (q) =>
          q.quotationNumber === quotation.quotationNumber &&
          q.version > quotation.version
      ),
    [siblingQuotations, quotation.quotationNumber, quotation.version]
  );

  const [activePanel, setActivePanel] = useState<ActiveInlinePanel>(null);
  const [working, setWorking] = useState(false);
  const [pdfWorking, setPdfWorking] = useState(false);
  const [responseMode, setResponseMode] = useState<"ACCEPTED" | "REJECTED" | null>(null);
  const [convertOpen, setConvertOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const actionKeys = useRef(new Map<string, string>());

  // Send Email modal state
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailAttachPdf, setEmailAttachPdf] = useState(true);

  // Record Sent state
  const [sentMethod, setSentMethod] = useState<NonNullable<Quotation["sentMethod"]>>("WHATSAPP");
  const [sentReference, setSentReference] = useState("");
  const [sentNote, setSentNote] = useState("");

  // Follow-up modal state
  const [fuCommType, setFuCommType] = useState<FollowUpCommunicationType>("Call");
  const [fuNextAt, setFuNextAt] = useState(defaultFollowUpInput);
  const [fuInterest, setFuInterest] = useState<FollowUpInterestLevel>("Interested");
  const [fuResponse, setFuResponse] = useState("");
  const [fuNotes, setFuNotes] = useState("");
  const [fuRemarks, setFuRemarks] = useState("");

  const openOrTogglePanel = (panel: ActiveInlinePanel) => {
    setError("");
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  function getActionKey(name: string): string {
    let key = actionKeys.current.get(name);
    if (!key) {
      key = buildIdempotencyKey();
      actionKeys.current.set(name, key);
    }
    return key;
  }

  function clearActionKey(name: string) {
    actionKeys.current.delete(name);
  }

  function notifyWorkspaceSynced() {
    window.dispatchEvent(new Event("crm-work-updated"));
    window.dispatchEvent(new Event("employee-notifications-updated"));
  }

  async function handleDownloadPdf(version = quotation.version) {
    setPdfWorking(true);
    setError("");
    try {
      const blob = await getQuotationPdf(quotation.id, version);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${quotation.quotationNumber}-v${version}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Downloaded ${quotation.quotationNumber}-v${version}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download approved PDF.");
    } finally {
      setPdfWorking(false);
    }
  }

  async function handleSubmitForApproval() {
    setWorking(true);
    setError("");
    setNotice("");
    const actionName = `submit-${quotation.id}-v${quotation.version}`;
    try {
      const updated = await submitQuotation(quotation.id, getActionKey(actionName));
      clearActionKey(actionName);
      setActivePanel(null);
      setNotice("Quotation submitted to Master Admin for approval.");
      onQuotationUpdated(updated, "Quotation submitted to Master Admin for approval.");
      notifyWorkspaceSynced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit quotation for approval.");
    } finally {
      setWorking(false);
    }
  }

  function openEmailPanel() {
    const serviceSummary =
      quotation.lineItems.map((i) => i.serviceName).filter(Boolean).join(", ") ||
      quotation.title ||
      lead?.requirement ||
      "Services";
    const customerName = quotation.clientDetails?.name || lead?.clientName || quotation.clientDetails?.company || "Client";
    setEmailTo(quotation.clientDetails?.email || lead?.email || "");
    setEmailSubject(`Quotation ${quotation.quotationNumber} (v${quotation.version}) — ${serviceSummary}`);
    setEmailMessage(
      `Dear ${customerName},\n\nPlease find attached our approved quotation ${quotation.quotationNumber} (v${quotation.version}) for ${serviceSummary} totaling ${formatPaise(quotation.totals.grandTotalPaise)}.\n\nPlease review and confirm so we can proceed.`
    );
    setEmailAttachPdf(true);
    openOrTogglePanel("email");
  }

  async function handleSendEmail() {
    if (!emailTo.trim()) {
      setError("Recipient email is required.");
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const res = await sendQuotationViaEmail(quotation.id, {
        recipientEmail: emailTo.trim(),
        subject: emailSubject.trim() || undefined,
        message: emailMessage.trim() || undefined,
        attachPdf: emailAttachPdf,
      });
      setActivePanel(null);
      const deliveryMsg =
        res.emailJob.status === "SENT"
          ? `Quotation email sent to ${emailTo.trim()}.`
          : `Quotation email queued (${res.emailJob.status}) for ${emailTo.trim()}.`;
      setNotice(deliveryMsg);
      onRefreshAll();
      notifyWorkspaceSynced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send quotation email.");
    } finally {
      setWorking(false);
    }
  }

  function handleShareWhatsApp() {
    const phoneDigits = normalizeWhatsAppPhone(quotation.clientDetails?.phone || lead?.phone);
    if (!phoneDigits) {
      setError("Client phone number is missing on this lead/quotation. Add phone details before sharing on WhatsApp.");
      return;
    }
    const customerName = quotation.clientDetails?.name || lead?.clientName || "Customer";
    const serviceSummary =
      quotation.lineItems.map((i) => i.serviceName).filter(Boolean).join(", ") || quotation.title || "Services";
    const text = [
      `Hello ${customerName},`,
      `Please review Quotation ${quotation.quotationNumber} (v${quotation.version}) for ${serviceSummary}.`,
      `Total Amount: ${formatPaise(quotation.totals.grandTotalPaise)}`,
      `Valid Until: ${formatQuotationDate(quotation.validUntil)}`,
      "",
      "Kindly reply here to confirm acceptance or request revisions.",
    ].join("\n");
    const waUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    setSentMethod("WHATSAPP");
    setSentNote(`Shared quotation ${quotation.quotationNumber} v${quotation.version} via WhatsApp (+${phoneDigits}).`);
    setActivePanel("record_sent");
    setNotice("WhatsApp share link opened. Click Confirm Sent below after sending the message/PDF.");
  }

  async function handleRecordSent() {
    setWorking(true);
    setError("");
    setNotice("");
    const actionName = `sent-${quotation.id}-v${quotation.version}`;
    try {
      const updated = await recordQuotationSent(
        quotation.id,
        {
          sentMethod,
          sentReference: sentReference.trim() || undefined,
          sentNote: sentNote.trim() || undefined,
        },
        getActionKey(actionName)
      );
      clearActionKey(actionName);
      setActivePanel(null);
      setSentReference("");
      setSentNote("");
      setNotice("Quotation marked as Sent to Customer. You can now record Customer Acceptance or Rejection.");
      onQuotationUpdated(updated, "Quotation recorded as sent to customer.");
      notifyWorkspaceSynced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record quotation delivery.");
    } finally {
      setWorking(false);
    }
  }

  async function handleCreateRevision() {
    setWorking(true);
    setError("");
    setNotice("");
    const actionName = `revise-${quotation.id}-v${quotation.version}`;
    try {
      const revised = await startQuotationRevision(quotation.id, getActionKey(actionName));
      clearActionKey(actionName);
      setNotice(`Draft revision v${revised.version} created from v${quotation.version}.`);
      if (onQuotationCreated) {
        onQuotationCreated(revised, `Created draft v${revised.version} for revision.`);
      } else {
        onRefreshAll();
      }
      notifyWorkspaceSynced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create quotation revision.");
    } finally {
      setWorking(false);
    }
  }

  async function handleScheduleFollowUp() {
    if (!lead?.id) {
      setError("Lead reference is required to schedule a follow-up.");
      return;
    }
    if (!fuNextAt) {
      setError("Please select the next follow-up date and time.");
      return;
    }
    if (!fuResponse.trim() || !fuNotes.trim()) {
      setError("Customer response summary and discussion notes are required.");
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    const actionName = `followup-${quotation.id}-${fuNextAt}`;
    try {
      await createLeadFollowUp(
        lead.id,
        {
          communicationType: fuCommType,
          contactedAt: new Date().toISOString(),
          nextFollowUpAt: new Date(fuNextAt).toISOString(),
          interestLevel: fuInterest,
          customerResponse: fuResponse.trim(),
          discussionNotes: fuNotes.trim(),
          employeeRemarks: fuRemarks.trim(),
          quotationRequired: true,
          quotationId: quotation.id,
          quotationNumber: quotation.quotationNumber,
        },
        getActionKey(actionName)
      );
      clearActionKey(actionName);
      setActivePanel(null);
      setFuResponse("");
      setFuNotes("");
      setFuRemarks("");
      setNotice(`Next follow-up scheduled for ${formatDateTime(new Date(fuNextAt).toISOString())}.`);
      onRefreshAll();
      notifyWorkspaceSynced();
      window.dispatchEvent(new Event("crm-lead-followups-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not schedule next follow-up.");
    } finally {
      setWorking(false);
    }
  }

  const timelineSteps = useMemo(() => buildLifecycleSteps(quotation), [quotation]);
  const workVersion = acceptedVersion?.convertedWorkId ? acceptedVersion : quotation;
  const workSummary = workVersion.convertedWorkSummary;
  const workHref = workSummary
    ? isAdmin
      ? `/master-admin/work/${workSummary.id}`
      : `/employee/tasks/${workSummary.code ?? workSummary.id}`
    : "";

  return (
    <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
      {/* Compact Lifecycle Timeline */}
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Quotation lifecycle stages">
        {timelineSteps.map((step, index) => (
          <div key={step.key} className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${stepBadgeClasses(step.state)}`}
            >
              {step.label}
            </span>
            {index < timelineSteps.length - 1 && (
              <span className="text-[10px] text-muted" aria-hidden>
                →
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Stage Context Banner */}
      {quotation.status === "PENDING_APPROVAL" && (
        <div className="rounded-control border border-warning/30 bg-warning-soft/40 px-3 py-2 text-xs text-fg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-warning">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              Awaiting Master Admin Approval
            </span>
            {submittedTimestamp && (
              <span className="text-muted">Submitted {formatDateTime(submittedTimestamp)}</span>
            )}
          </div>
          {adminRemarks && (
            <p className="mt-1 text-muted">
              <span className="font-semibold text-fg">Admin remarks:</span> {adminRemarks}
            </p>
          )}
        </div>
      )}

      {quotation.status === "REVISION_REQUESTED" && adminRemarks && (
        <div className="rounded-control border border-warning/40 bg-warning-soft/50 px-3 py-2 text-xs text-fg">
          <p className="font-bold text-warning">Master Admin requested revisions</p>
          <p className="mt-0.5 text-muted">{adminRemarks}</p>
        </div>
      )}

      {quotation.status === "REJECTED" && quotation.rejectionType === "APPROVAL" && (
        <div className="rounded-control border border-danger/30 bg-danger-soft/40 px-3 py-2 text-xs text-fg">
          <p className="font-bold text-danger">Rejected by Master Admin</p>
          {quotation.rejectionReason && <p className="mt-0.5 text-muted">{quotation.rejectionReason}</p>}
        </div>
      )}

      {quotation.status === "REJECTED" && quotation.customerDecisionStatus && (
        <div className="rounded-control border border-danger/30 bg-danger-soft/40 px-3 py-2 text-xs text-fg space-y-1">
          <p className="font-bold text-danger">
            Customer Response: {quotation.customerDecisionStatus.replaceAll("_", " ")} ·{" "}
            {quotation.rejectionCategory
              ? customerRejectionLabel(quotation.rejectionCategory)
              : "Reason: Not Recorded"}
          </p>
          <p className="text-muted">
            {quotation.rejectionReason || quotation.customerDecision?.note || "Not Recorded"}
          </p>
          <div className="flex flex-wrap gap-3 text-[11px] text-muted">
            {quotation.customerDecision?.decidedAt && (
              <span>Date: {formatDate(quotation.customerDecision.decidedAt)}</span>
            )}
            {quotation.customerDecision?.negotiationRequired && (
              <span className="font-semibold text-warning">Negotiation required</span>
            )}
            {(quotation.customerDecision?.followUpDate || quotation.changeRequestDetails?.followUpDate) && (
              <span>
                Next follow-up:{" "}
                {formatDate(
                  quotation.customerDecision?.followUpDate ||
                    quotation.changeRequestDetails?.followUpDate ||
                    ""
                )}
              </span>
            )}
          </div>
        </div>
      )}

      {acceptedVersion && (
        <div className="rounded-control border border-success/30 bg-success-soft/30 px-3 py-2 text-xs text-fg space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Customer Accepted v{acceptedVersion.version}
            </span>
            {acceptedVersion.customerDecisionVerificationStatus === "VERIFIED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success">
                <ShieldCheck className="h-3 w-3" aria-hidden />
                Verified by Master Admin
                {acceptedVersion.customerDecisionVerifiedByName ? ` (${acceptedVersion.customerDecisionVerifiedByName})` : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning">
                <Clock3 className="h-3 w-3" aria-hidden />
                Pending Admin Verification
              </span>
            )}
          </div>
          {acceptedVersion.customerDecision && (
            <p className="text-muted">
              Confirmed on {formatDate(acceptedVersion.customerDecision.decidedAt)}
              {acceptedVersion.customerDecision.evidenceType
                ? ` via ${acceptedVersion.customerDecision.evidenceType.replaceAll("_", " ")}`
                : ""}
              {acceptedVersion.customerDecision.evidenceReference ? ` (Ref: ${acceptedVersion.customerDecision.evidenceReference})` : ""}
              {acceptedVersion.customerDecision.note ? ` — ${acceptedVersion.customerDecision.note}` : ""}
            </p>
          )}
          {isAdmin && !acceptedVersion.convertedWorkId && (
            <button type="button" onClick={() => setConvertOpen(true)} className="rounded-control bg-accent px-3 py-1.5 font-bold text-accent-fg">
              Confirm Acceptance &amp; Assign Work
            </button>
          )}
        </div>
      )}

      {/* Converted Work Order Card */}
      {(workSummary || workVersion.convertedWorkCode) && (
        <div className="rounded-control border border-info/30 bg-info-soft/25 px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-bold text-fg">
                Work Order Assigned: {workSummary?.code ?? workVersion.convertedWorkCode}
                {workSummary?.title ? ` · ${workSummary.title}` : ""}
              </p>
              <p className="text-muted">
                Status: <span className="font-semibold text-fg">{workSummary?.status ?? "Pending"}</span>
                {workSummary?.assignedEmployeeName ? ` · Assignee: ${workSummary.assignedEmployeeName}` : ""}
                {workSummary?.deadline ? ` · Target: ${formatDate(workSummary.deadline)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 font-num text-[11px] font-bold text-fg tabular-nums">
                <ClipboardCheck className="h-3.5 w-3.5 text-accent" aria-hidden />
                {workSummary?.progress ?? 0}%
              </span>
              {workSummary && (workSummary.canEmployeeOpen || isAdmin) ? (
                <Link
                  href={workHref}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg hover:bg-accent-hover"
                >
                  Open Task <ArrowUpRight className="h-3 w-3" aria-hidden />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                  <Lock className="h-3 w-3" aria-hidden /> Execution Team
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-control border border-success/30 bg-success-soft px-3 py-2 text-xs text-success">
          {notice}
        </p>
      )}

      {activeSentVersion && activeSentVersion.version !== quotation.version && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-info/30 bg-info-soft/30 px-3 py-2 text-xs">
          <p className="font-semibold text-fg">
            Version {activeSentVersion.version} has been sent to the customer. Version {quotation.version} is currently a draft.
          </p>
          <button
            type="button"
            disabled={pdfWorking || !canOpenApprovedPdf(activeSentVersion)}
            onClick={() => void handleDownloadPdf(activeSentVersion.version)}
            className="rounded-control border border-border bg-surface px-2.5 py-1 font-bold text-fg disabled:opacity-50"
          >
            View Version {activeSentVersion.version}
          </button>
        </div>
      )}

      {/* Primary Action Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => openOrTogglePanel("view")}
          className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2"
        >
          <Eye className="h-3 w-3" aria-hidden />
          {activePanel === "view" ? "Hide Quote" : "View Quotation"}
        </button>

        {/* DRAFT / REVISION_REQUESTED actions */}
        {isEditable && (
          <>
            <button
              type="button"
              onClick={() => openOrTogglePanel("edit")}
              className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2"
            >
              <Pencil className="h-3 w-3" aria-hidden />
              {activePanel === "edit" ? "Close Editor" : "Edit Quotation"}
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => openOrTogglePanel("submit_confirm")}
              className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <Send className="h-3 w-3" aria-hidden /> Submit for Approval
            </button>
          </>
        )}

        {/* APPROVED actions */}
        {quotation.status === "APPROVED" && (
          <>
            <button
              type="button"
              disabled={pdfWorking || !allowPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
            >
              {pdfWorking ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <ArrowDownToLine className="h-3 w-3" aria-hidden />}
              Download Approved PDF
            </button>
            <button
              type="button"
              disabled={working || isExpiredByDate}
              title={isExpiredByDate ? "Quotation validity date has expired" : undefined}
              onClick={openEmailPanel}
              className="inline-flex items-center gap-1 rounded-control bg-fg px-2.5 py-1 text-[11px] font-bold text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Mail className="h-3 w-3" aria-hidden /> Send via Email
            </button>
            <button
              type="button"
              disabled={working || isExpiredByDate}
              title={isExpiredByDate ? "Quotation validity date has expired" : undefined}
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1 rounded-control border border-success/40 bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <MessageCircle className="h-3 w-3" aria-hidden /> Share via WhatsApp
            </button>
            <button
              type="button"
              disabled={working || isExpiredByDate}
              onClick={() => openOrTogglePanel("record_sent")}
              className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <Send className="h-3 w-3" aria-hidden /> Record as Sent
            </button>
          </>
        )}

        {/* SENT actions */}
        {activeSentVersion && (
          <>
            {canOpenApprovedPdf(activeSentVersion) && (
              <button
                type="button"
                disabled={pdfWorking}
                onClick={() => void handleDownloadPdf(activeSentVersion.version)}
                className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                {pdfWorking ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <FileText className="h-3 w-3" aria-hidden />}
                Approved PDF
              </button>
            )}
            <button
              type="button"
              disabled={working}
              onClick={() => setResponseMode("ACCEPTED")}
              className="inline-flex items-center gap-1 rounded-control bg-success px-2.5 py-1 text-[11px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden /> Customer Accepted v{activeSentVersion.version}
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => setResponseMode("REJECTED")}
              className="inline-flex items-center gap-1 rounded-control border border-danger/40 bg-danger-soft px-2.5 py-1 text-[11px] font-bold text-danger transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <XCircle className="h-3 w-3" aria-hidden /> Customer Rejected
            </button>
            {lead?.id && (
              <button
                type="button"
                disabled={working}
                onClick={() => openOrTogglePanel("followup")}
                className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                <CalendarPlus className="h-3 w-3" aria-hidden /> Follow-up Later
              </button>
            )}
          </>
        )}

        {/* REJECTED / EXPIRED revision & follow-up */}
        {(quotation.status === "REJECTED" || quotation.status === "EXPIRED") && (
          <>
            {!hasHigherVersion && (
              <button
                type="button"
                disabled={working}
                onClick={() => void handleCreateRevision()}
                className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {working ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <RotateCcw className="h-3 w-3" aria-hidden />}
                Create Revision (v{quotation.version + 1})
              </button>
            )}
            {lead?.id && quotation.status === "REJECTED" && (
              <button
                type="button"
                disabled={working}
                onClick={() => openOrTogglePanel("followup")}
                className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                <CalendarPlus className="h-3 w-3" aria-hidden /> Schedule Next Follow-up
              </button>
            )}
          </>
        )}

        {/* Secondary link to full quotation detail if needed */}
        <Link
          href={quoteDetailHref}
          className="ml-auto inline-flex items-center gap-1 rounded-control px-2 py-1 text-[11px] font-semibold text-muted hover:text-fg"
        >
          Full Page <ArrowUpRight className="h-3 w-3" aria-hidden />
        </Link>
      </div>

      {quotation.status === "APPROVED" && isExpiredByDate && (
        <p className="text-[11px] text-danger">
          Validity date ({formatQuotationDate(quotation.validUntil)}) has passed. Create a new revision or extend validity before sending.
        </p>
      )}

      {/* INLINE PANEL: View Quotation */}
      {activePanel === "view" && (
        <div className="space-y-3 rounded-control border border-border bg-surface p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <div>
              <p className="font-bold text-fg">
                {quotation.quotationNumber} · v{quotation.version} {quotation.title ? `— ${quotation.title}` : ""}
              </p>
              <p className="text-muted">
                Client: {quotation.clientDetails?.name}
                {quotation.clientDetails?.company ? ` (${quotation.clientDetails.company})` : ""}
                {quotation.preparedByName ? ` · Prepared by ${quotation.preparedByName}` : ""}
              </p>
            </div>
            <button type="button" onClick={() => setActivePanel(null)} aria-label="Close quotation preview" className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase text-muted">
                  <th className="pb-1.5 pr-2">Service</th>
                  <th className="pb-1.5 pr-2">Qty</th>
                  <th className="pb-1.5 pr-2">Unit Rate</th>
                  <th className="pb-1.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {quotation.lineItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-1.5 pr-2">
                      <p className="font-semibold text-fg">{item.serviceName}</p>
                      {item.description && <p className="text-[11px] text-muted">{item.description}</p>}
                    </td>
                    <td className="py-1.5 pr-2 font-num tabular-nums">
                      {(item.quantityMilli / 1000).toLocaleString("en-IN")} {item.unit}
                    </td>
                    <td className="py-1.5 pr-2 font-num tabular-nums">{formatPaise(item.unitRatePaise)}</td>
                    <td className="py-1.5 text-right font-num font-semibold text-fg tabular-nums">
                      {formatPaise(item.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 rounded-control bg-surface-2/60 p-2.5 sm:grid-cols-4 font-num text-xs">
            <div>
              <span className="text-muted">Subtotal</span>
              <p className="font-bold text-fg">{formatPaise(quotation.totals.subtotalPaise)}</p>
            </div>
            <div>
              <span className="text-muted">Discount</span>
              <p className="font-bold text-fg">{formatPaise(quotation.totals.discountPaise)}</p>
            </div>
            <div>
              <span className="text-muted">GST / Tax</span>
              <p className="font-bold text-fg">{formatPaise(quotation.totals.taxPaise)}</p>
            </div>
            <div>
              <span className="text-muted">Grand Total</span>
              <p className="font-extrabold text-accent">{formatPaise(quotation.totals.grandTotalPaise)}</p>
            </div>
          </div>

          {(quotation.scopeOfWork || quotation.deliverables || quotation.estimatedTimeline) && (
            <div className="grid gap-2 sm:grid-cols-3">
              {quotation.scopeOfWork && (
                <div>
                  <p className="font-bold text-fg">Scope of Work</p>
                  <p className="mt-0.5 whitespace-pre-line text-muted">{quotation.scopeOfWork}</p>
                </div>
              )}
              {quotation.deliverables && (
                <div>
                  <p className="font-bold text-fg">Deliverables</p>
                  <p className="mt-0.5 whitespace-pre-line text-muted">{quotation.deliverables}</p>
                </div>
              )}
              {quotation.estimatedTimeline && (
                <div>
                  <p className="font-bold text-fg">Timeline &amp; Terms</p>
                  <p className="mt-0.5 text-muted">{quotation.estimatedTimeline}</p>
                  <p className="mt-0.5 text-muted">{quotation.paymentTerms}</p>
                </div>
              )}
            </div>
          )}

          {quotation.history && quotation.history.length > 0 && (
            <div className="border-t border-border pt-2">
              <p className="mb-1.5 font-bold uppercase tracking-wide text-[10px] text-muted">Audit Trail</p>
              <ul className="space-y-1 max-h-36 overflow-y-auto pr-1">
                {[...quotation.history].reverse().map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-fg">
                      <span className="font-semibold">{h.action.replaceAll("_", " ")}</span> by {h.actorName} (v{h.version})
                      {h.note ? ` — ${h.note}` : ""}
                    </span>
                    <span className="text-muted">{formatDateTime(h.at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* INLINE PANEL: Edit Quotation */}
      {activePanel === "edit" && isEditable && (
        <div className="rounded-control border border-accent/30 bg-surface p-3.5">
          <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
            <p className="text-xs font-bold text-fg">
              Editing {quotation.quotationNumber} v{quotation.version}
            </p>
            <button type="button" onClick={() => setActivePanel(null)} className="text-xs font-semibold text-muted hover:text-fg">
              Cancel
            </button>
          </div>
          <QuotationEditor
            audience={audience}
            initialQuotation={quotation}
            onSaved={(updated) => {
              setActivePanel(null);
              setNotice("Quotation updated.");
              onQuotationUpdated(updated, "Quotation updated.");
              notifyWorkspaceSynced();
            }}
            onCancel={() => setActivePanel(null)}
          />
        </div>
      )}

      {/* INLINE PANEL: Submit Confirmation */}
      {activePanel === "submit_confirm" && isEditable && (
        <div className="space-y-2.5 rounded-control border border-accent/30 bg-accent-soft/20 p-3 text-xs">
          <p className="font-bold text-fg">
            Submit {quotation.quotationNumber} v{quotation.version} ({formatPaise(quotation.totals.grandTotalPaise)}) to Master Admin for approval?
          </p>
          <p className="text-muted">
            Once submitted, line items and pricing will lock while Master Admin reviews the quotation.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => setActivePanel(null)}
              className="rounded-control border border-border bg-surface px-3 py-1.5 font-bold text-fg hover:bg-surface-2"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => void handleSubmitForApproval()}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {working && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              Confirm &amp; Submit
            </button>
          </div>
        </div>
      )}

      {/* INLINE PANEL: Send Quotation via Email (SMTP) */}
      {activePanel === "email" && quotation.status === "APPROVED" && (
        <div className="space-y-2.5 rounded-control border border-border bg-surface p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-bold text-fg">Send Approved Quotation via Email</p>
            <button type="button" onClick={() => setActivePanel(null)} aria-label="Close email form" className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="font-semibold text-muted">
              Recipient Email *
              <input
                type="email"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="client@company.com"
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
            <label className="font-semibold text-muted">
              Subject
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
          </div>
          <label className="block font-semibold text-muted">
            Message
            <textarea
              rows={3}
              value={emailMessage}
              onChange={(e) => setEmailMessage(e.target.value)}
              className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-semibold text-fg">
              <input
                type="checkbox"
                checked={emailAttachPdf}
                onChange={(e) => setEmailAttachPdf(e.target.checked)}
                className="h-3.5 w-3.5 accent-accent"
              />
              Attach Approved PDF ({quotation.quotationNumber}-v{quotation.version}.pdf)
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={working}
                onClick={() => setActivePanel(null)}
                className="rounded-control border border-border bg-surface px-3 py-1.5 font-bold text-fg hover:bg-surface-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => void handleSendEmail()}
                className="inline-flex items-center gap-1.5 rounded-control bg-fg px-3 py-1.5 font-bold text-bg hover:opacity-90 disabled:opacity-50"
              >
                {working && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                Send Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE PANEL: Record as Sent to Customer */}
      {activePanel === "record_sent" && quotation.status === "APPROVED" && (
        <div className="space-y-2.5 rounded-control border border-border bg-surface p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-bold text-fg">Record Quotation Delivery to Customer</p>
            <button type="button" onClick={() => setActivePanel(null)} aria-label="Close sent form" className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="font-semibold text-muted">
              Delivery Channel
              <select
                value={sentMethod}
                onChange={(e) => setSentMethod(e.target.value as NonNullable<Quotation["sentMethod"]>)}
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              >
                {SENT_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="font-semibold text-muted sm:col-span-2">
              Reference (Email ID / WhatsApp / Handover ref)
              <input
                type="text"
                maxLength={200}
                value={sentReference}
                onChange={(e) => setSentReference(e.target.value)}
                placeholder="e.g. Sent on +91 98... or Gmail thread"
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
          </div>
          <label className="block font-semibold text-muted">
            Delivery Note (optional)
            <input
              type="text"
              maxLength={400}
              value={sentNote}
              onChange={(e) => setSentNote(e.target.value)}
              placeholder="Any message shared with customer..."
              className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => setActivePanel(null)}
              className="rounded-control border border-border bg-surface px-3 py-1.5 font-bold text-fg hover:bg-surface-2"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => void handleRecordSent()}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {working && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              Mark Sent to Customer
            </button>
          </div>
        </div>
      )}

      {responseMode && activeSentVersion && (
        <CustomerResponseModal
          open
          onClose={() => setResponseMode(null)}
          quotation={quotation}
          version={activeSentVersion.version}
          audience={audience}
          decision={responseMode}
          onSaved={(updated) => {
            setResponseMode(null);
            onQuotationUpdated(
              updated,
              responseMode === "ACCEPTED" ? "Customer acceptance recorded." : "Customer rejection recorded."
            );
            notifyWorkspaceSynced();
          }}
        />
      )}

      {isAdmin && convertOpen && acceptedVersion && (
        <ConvertToWorkModal
          open
          onClose={() => setConvertOpen(false)}
          quotation={quotation}
          acceptedVersion={acceptedVersion}
          onConverted={(result) => {
            setConvertOpen(false);
            onQuotationUpdated(result.quotation, `Work Order ${result.work.code} assigned.`);
            onRefreshAll();
            notifyWorkspaceSynced();
          }}
        />
      )}

      {/* INLINE MODAL / PANEL: Schedule Next Follow-up */}
      {activePanel === "followup" && lead?.id && (
        <div className="space-y-3 rounded-control border border-border bg-surface p-3.5 text-xs">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <p className="font-bold text-fg">
              Schedule Next Follow-up · {quotation.quotationNumber} v{quotation.version}
            </p>
            <button type="button" onClick={() => setActivePanel(null)} aria-label="Close follow-up form" className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="font-semibold text-muted">
              Communication Channel
              <select
                value={fuCommType}
                onChange={(e) => setFuCommType(e.target.value as FollowUpCommunicationType)}
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              >
                <option value="Call">Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Email</option>
                <option value="Meeting">Meeting</option>
              </select>
            </label>
            <label className="font-semibold text-muted">
              Next Follow-up Date &amp; Time *
              <input
                type="datetime-local"
                value={fuNextAt}
                onChange={(e) => setFuNextAt(e.target.value)}
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
            <label className="font-semibold text-muted">
              Interest Level
              <select
                value={fuInterest}
                onChange={(e) => setFuInterest(e.target.value as FollowUpInterestLevel)}
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              >
                <option value="Interested">Interested</option>
                <option value="Neutral">Neutral</option>
                <option value="Unsure">Unsure</option>
                <option value="Not Interested">Not Interested</option>
              </select>
            </label>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="font-semibold text-muted">
              Customer Response Summary *
              <input
                type="text"
                maxLength={300}
                value={fuResponse}
                onChange={(e) => setFuResponse(e.target.value)}
                placeholder="e.g. Asked to call after Friday review"
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
            <label className="font-semibold text-muted">
              Internal Remarks (optional)
              <input
                type="text"
                maxLength={300}
                value={fuRemarks}
                onChange={(e) => setFuRemarks(e.target.value)}
                placeholder="Notes for next call..."
                className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
              />
            </label>
          </div>

          <label className="block font-semibold text-muted">
            Discussion Notes *
            <textarea
              rows={2}
              maxLength={1000}
              value={fuNotes}
              onChange={(e) => setFuNotes(e.target.value)}
              placeholder="Summarize conversation around this quotation..."
              className="mt-1 w-full rounded-control border border-border bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-accent"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => setActivePanel(null)}
              className="rounded-control border border-border bg-surface px-3 py-1.5 font-bold text-fg hover:bg-surface-2"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => void handleScheduleFollowUp()}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {working && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              Save Follow-up
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
