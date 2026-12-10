"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  Pencil,
  RotateCcw,
  Send,
  ShieldCheck,
  Workflow,
  XCircle,
} from "lucide-react";
import { QuotationEditor } from "./QuotationEditor";
import { CommercialConfirmationSection } from "./CommercialConfirmationSection";
import { ConvertToWorkModal } from "./ConvertToWorkModal";
import { CustomerResponseModal } from "./CustomerResponseModal";
import {
  CUSTOMER_REJECTION_CATEGORIES,
  customerRejectionLabel,
  approveQuotation,
  expireQuotation,
  formatPaise,
  formatQuotationDate,
  getQuotation,
  getQuotationPdf,
  getActiveSentQuotationVersion,
  getAcceptedQuotationVersion,
  parseRupeesToPaise,
  recordCustomerDecision,
  recordQuotationSent,
  rejectQuotation,
  requestQuotationRevision,
  startQuotationRevision,
  submitQuotation,
  type CustomerDecisionEvidenceType,
  type CustomerDecisionStatus,
  type Quotation,
} from "@/lib/api/quotations";
import { sendQuotationViaEmail } from "@/lib/api/communications";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate, formatDateTime } from "@/lib/format";

function isEditable(quote: Quotation) {
  return quote.status === "DRAFT" || quote.status === "REVISION_REQUESTED";
}

function canOpenPdf(quote: Pick<Quotation, "status" | "approvalStatus">) {
  return (
    quote.approvalStatus === "APPROVED" &&
    ["APPROVED", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"].includes(quote.status)
  );
}

function statusColor(status: Quotation["status"]) {
  if (status === "APPROVED" || status === "ACCEPTED") return "bg-success-soft text-success";
  if (status === "PENDING_APPROVAL" || status === "REVISION_REQUESTED") return "bg-warning-soft text-warning";
  if (status === "REJECTED" || status === "EXPIRED") return "bg-danger-soft text-danger";
  if (status === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

const EVIDENCE_OPTIONS: Array<{ value: CustomerDecisionEvidenceType; label: string }> = [
  { value: "EMAIL", label: "Email confirmation" },
  { value: "WHATSAPP", label: "WhatsApp confirmation" },
  { value: "SIGNED_DOCUMENT", label: "Signed quotation" },
  { value: "IN_PERSON", label: "In-person confirmation" },
  { value: "PHONE_CALL", label: "Phone call confirmation" },
  { value: "OTHER", label: "Other documented evidence" },
];

function customerDecisionColor(status?: CustomerDecisionStatus) {
  const effective = status ?? "NOT_SENT";
  if (effective === "ACCEPTED") return "bg-success-soft text-success";
  if (effective === "REJECTED") return "bg-danger-soft text-danger";
  if (effective === "CHANGES_REQUESTED") return "bg-warning-soft text-warning";
  if (effective === "SENT") return "bg-info-soft text-info";
  return "bg-surface-2 text-muted";
}

function advanceSummary(quote: Pick<Quotation, "advancePaymentType" | "advancePaymentValue" | "totals">) {
  if (!quote.advancePaymentType || quote.advancePaymentType === "NONE" || !quote.advancePaymentValue) {
    return "No advance required";
  }
  if (quote.advancePaymentType === "PERCENTAGE") {
    const pct = (quote.advancePaymentValue / 100).toFixed(2).replace(/\.00$/, "");
    const amount = Math.round((quote.totals.grandTotalPaise * quote.advancePaymentValue) / 10_000);
    return `${pct}% (${formatPaise(amount)})`;
  }
  return `${formatPaise(quote.advancePaymentValue)} fixed`;
}

export function QuotationDetail({
  initialQuotation,
  audience,
}: {
  initialQuotation: Quotation;
  audience: "admin" | "employee";
}) {
  const [quotation, setQuotation] = useState(initialQuotation);
  const [working, setWorking] = useState(false);
  const [adminEditing, setAdminEditing] = useState(false);
  const [draftEditorOpen, setDraftEditorOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");

  // Sending log state
  const [sentMethod, setSentMethod] = useState<NonNullable<Quotation["sentMethod"]>>("EMAIL");
  const [sentReference, setSentReference] = useState("");
  const [sentNote, setSentNote] = useState("");
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailAttachPdf, setEmailAttachPdf] = useState(true);

  // Customer response state
  const [decisionMode, setDecisionMode] = useState<"ACCEPTED" | "CHANGES_REQUESTED" | "REJECTED">("ACCEPTED");
  const [evidenceType, setEvidenceType] = useState<CustomerDecisionEvidenceType>("EMAIL");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [requestedAmountInput, setRequestedAmountInput] = useState("");
  const [requestedChanges, setRequestedChanges] = useState("");
  const [changeFollowUpDate, setChangeFollowUpDate] = useState("");
  const [rejectionCategory, setRejectionCategory] = useState<string>("");
  const [decisionDate, setDecisionDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  // Verification / conversion state
  const [convertOpen, setConvertOpen] = useState(false);
  const [responseMode, setResponseMode] = useState<"ACCEPTED" | "REJECTED" | null>(null);

  // PDF state
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfVersion, setPdfVersion] = useState(quotation.version);
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  const actionKeys = useRef(new Map<string, string>());

  const isAdmin = audience === "admin";
  const quotePath = isAdmin ? "/master-admin/quotations" : "/employee/quotations";
  const leadPath = isAdmin ? "/master-admin/leads" : "/employee/leads";
  const activeSentVersion = getActiveSentQuotationVersion(quotation);
  const acceptedVersion = getAcceptedQuotationVersion(quotation);
  const customerFacingVersion = acceptedVersion ?? activeSentVersion;

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  useLiveSync(["quotations", "purchase-orders", "works", "payments"], () => {
    getQuotation(quotation.id)
      .then((fresh) => {
        if (fresh) setQuotation(fresh);
      })
      .catch(() => {});
  });

  async function runAction(action: string, operation: (key: string) => Promise<Quotation>, message: string) {
    setWorking(true);
    setError("");
    setNotice("");
    let key = actionKeys.current.get(action);
    if (!key) {
      key = crypto.randomUUID();
      actionKeys.current.set(action, key);
    }
    try {
      const updated = await operation(key);
      actionKeys.current.delete(action);
      setQuotation(updated);
      if (updated.version !== quotation.version) setPdfVersion(updated.version);
      setReason("");
      setRequestedChanges("");
      setRequestedAmountInput("");
      setSentNote("");
      setSentReference("");
      setNotice(`${message}: ${updated.quotationNumber} · ${updated.status.replaceAll("_", " ")}.`);
    } catch (reasonError) {
      setError(reasonError instanceof Error ? reasonError.message : `Could not ${action.replaceAll("_", " ")}.`);
    } finally {
      setWorking(false);
    }
  }

  async function loadPdf(version = quotation.version, download = false) {
    setPdfLoading(true);
    setError("");
    try {
      const blob = await getQuotationPdf(quotation.id, version === quotation.version ? undefined : version);
      const nextUrl = URL.createObjectURL(blob);
      setPdfUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return nextUrl;
      });
      setPdfVersion(version);
      if (download) {
        const anchor = document.createElement("a");
        anchor.href = nextUrl;
        anchor.download = `${quotation.quotationNumber}-v${version}.pdf`;
        anchor.click();
      }
    } catch (reasonError) {
      setError(reasonError instanceof Error ? reasonError.message : "Could not generate the quotation PDF.");
    } finally {
      setPdfLoading(false);
    }
  }

  async function handleSubmitCustomerDecision() {
    if (decisionMode === "CHANGES_REQUESTED") {
      if (!requestedChanges.trim() && !reason.trim()) {
        setError("Describe the changes requested by the customer.");
        return;
      }
      let requestedAmountPaise: number | undefined;
      if (requestedAmountInput.trim()) {
        const parsed = parseRupeesToPaise(requestedAmountInput);
        if (parsed === null) {
          setError("Enter a valid target budget / amount in INR.");
          return;
        }
        requestedAmountPaise = parsed;
      }
      await runAction(
        "customer_changes",
        (key) =>
          recordCustomerDecision(
            quotation.id,
            {
              decision: "CHANGES_REQUESTED",
              evidenceType,
              evidenceReference: evidenceReference.trim(),
              requestedAmountPaise,
              requestedChanges: (requestedChanges.trim() || reason.trim()),
              followUpDate: changeFollowUpDate ? new Date(`${changeFollowUpDate}T12:00:00.000Z`).toISOString() : undefined,
              note: reason.trim() || requestedChanges.trim(),
            },
            key
          ),
        "Customer change request recorded"
      );
      return;
    }

    if (decisionMode === "REJECTED") {
      const trimmedRemarks = reason.trim();
      if (!rejectionCategory) {
        setError("Select a customer rejection category.");
        return;
      }
      if (trimmedRemarks.length < 5) {
        setError("Enter meaningful customer rejection remarks (at least 5 characters).");
        return;
      }
      if (!decisionDate) {
        setError("Select the customer decision date.");
        return;
      }
      await runAction(
        "customer_reject",
        (key) =>
          recordCustomerDecision(
            quotation.id,
            {
              decision: "REJECTED",
              version: quotation.version,
              evidenceType,
              evidenceReference: evidenceReference.trim(),
              rejectionCategory,
              note: trimmedRemarks,
              rejectionRemarks: trimmedRemarks,
              decidedAt: new Date(`${decisionDate}T12:00:00`).toISOString(),
            },
            key
          ),
        "Customer rejection recorded"
      );
      return;
    }

    await runAction(
      "customer_accept",
      (key) =>
        recordCustomerDecision(
          quotation.id,
          {
            decision: "ACCEPTED",
            evidenceType,
            evidenceReference: evidenceReference.trim(),
            note: reason.trim(),
          },
          key
        ),
      isAdmin ? "Customer acceptance recorded & verified" : "Customer acceptance reported for Master Admin verification"
    );
  }

  const expiryTime = new Date(quotation.validUntil).getTime();
  const isExpiredByDate = currentTime !== null && expiryTime < currentTime;
  const expiresSoon =
    currentTime !== null &&
    expiryTime >= currentTime &&
    expiryTime < currentTime + 7 * 24 * 60 * 60 * 1000;

  const effectiveCustomerDecision: CustomerDecisionStatus =
    acceptedVersion?.customerDecisionStatus ??
    activeSentVersion?.customerDecisionStatus ??
    quotation.customerDecisionStatus ??
    (quotation.status === "ACCEPTED"
      ? "ACCEPTED"
      : quotation.status === "REJECTED" && quotation.rejectionType === "CUSTOMER"
        ? "REJECTED"
        : quotation.status === "SENT"
          ? "SENT"
          : "NOT_SENT");

  const pendingAdminVerification =
    acceptedVersion?.customerDecisionVerificationStatus === "PENDING_VERIFICATION";

  const canStartRevision =
    ["APPROVED", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"].includes(quotation.status) ||
    (quotation.status === "REVISION_REQUESTED" && effectiveCustomerDecision === "CHANGES_REQUESTED");

  const canConvertToWork = Boolean(
    isAdmin &&
    acceptedVersion &&
    acceptedVersion.lineItems.length > 0 &&
    !acceptedVersion.convertedWorkId
  );
  const convertedVersion = acceptedVersion?.convertedWorkId
    ? acceptedVersion
    : quotation.convertedWorkId
      ? quotation
      : null;

  const selectedPdfVersion =
    pdfVersion === quotation.version
      ? quotation
      : quotation.versions.find((version) => version.version === pdfVersion);
  const canOpenSelectedPdf = Boolean(selectedPdfVersion && canOpenPdf(selectedPdfVersion));

  const versionTrail = [...quotation.versions.map((v) => v.version), quotation.version]
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .sort((a, b) => a - b);

  const hasScopeOrTermsDetails = Boolean(
    quotation.scopeOfWork ||
      quotation.deliverables ||
      quotation.estimatedTimeline ||
      quotation.exclusions ||
      quotation.paymentMilestones ||
      quotation.paymentTerms ||
      quotation.termsAndConditions ||
      (quotation.advancePaymentType && quotation.advancePaymentType !== "NONE")
  );

  return (
    <div className="space-y-5">
      <Link
        href={quotePath}
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to quotations
      </Link>

      {/* Header & Summary Card */}
      <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-num text-xs font-bold uppercase tracking-wide text-muted">
                {quotation.quotationNumber} · Version {quotation.version}
              </p>
              {versionTrail.length > 1 && (
                <div className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                  {versionTrail.map((ver, index) => (
                    <span key={ver} className="inline-flex items-center gap-1">
                      {index > 0 && <span>→</span>}
                      <span
                        className={`rounded px-1.5 py-0.5 font-num ${
                          ver === quotation.version
                            ? "bg-accent-soft font-bold text-accent"
                            : "bg-surface-2 text-muted"
                        }`}
                      >
                        v{ver}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <h2 className="text-xl font-extrabold text-fg">
              {quotation.title || quotation.clientDetails.company || quotation.clientDetails.name}
            </h2>
            <p className="text-sm text-muted">
              <span className="font-semibold text-fg">
                {quotation.clientDetails.company || quotation.clientDetails.name}
              </span>
              {quotation.leadId && (
                <>
                  {" · "}
                  <Link href={`${leadPath}/${quotation.leadId}`} className="font-semibold text-accent hover:underline">
                    {quotation.leadCode || "Linked lead"}
                  </Link>
                </>
              )}
              {quotation.clientDetails.phone || quotation.clientDetails.email
                ? ` · ${quotation.clientDetails.phone || quotation.clientDetails.email}`
                : ""}
              {quotation.preparedByName ? ` · Prepared by ${quotation.preparedByName}` : ""}
            </p>
          </div>
          <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-bold uppercase ${statusColor(quotation.status)}`}>
            {quotation.status.replaceAll("_", " ")}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Internal Approval</p>
            <p className="mt-1 text-sm font-bold text-fg">{quotation.approvalStatus.replaceAll("_", " ")}</p>
          </div>
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Customer Decision</p>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${customerDecisionColor(effectiveCustomerDecision)}`}>
                {effectiveCustomerDecision.replaceAll("_", " ")}
              </span>
              {pendingAdminVerification && (
                <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning">
                  Unverified
                </span>
              )}
            </div>
          </div>
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Valid from</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">{formatQuotationDate(quotation.validFrom)}</p>
          </div>
          <div className="rounded-control border border-border bg-surface-2/60 p-3">
            <p className="label-caps text-[10px]">Valid until</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">{formatQuotationDate(quotation.validUntil)}</p>
          </div>
          <div className="col-span-2 rounded-control border border-border bg-surface-2/60 p-3 sm:col-span-1">
            <p className="label-caps text-[10px]">Grand total</p>
            <p className="mt-1 font-num text-sm font-extrabold text-fg">{formatPaise(quotation.totals.grandTotalPaise)}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {isEditable(quotation) && (
            <>
              <button
                type="button"
                onClick={() => setDraftEditorOpen((open) => !open)}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                {draftEditorOpen ? "Close Editor" : "Edit Quotation"}
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => void runAction("submit", (key) => submitQuotation(quotation.id, key), "Submitted for approval")}
                className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden /> Submit for Approval
              </button>
            </>
          )}
          {quotation.status === "PENDING_APPROVAL" && (
            <p className="rounded-control bg-warning-soft px-3 py-2 text-xs font-bold text-warning">
              Awaiting Master Admin Approval
            </p>
          )}
          {quotation.status === "APPROVED" && (
            <button
              type="button"
              disabled={!canOpenPdf(quotation)}
              onClick={() => void loadPdf(quotation.version, true)}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg disabled:opacity-50"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden /> Download PDF
            </button>
          )}
          {activeSentVersion && (
            <>
              <button
                type="button"
                onClick={() => void loadPdf(activeSentVersion.version, true)}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden /> Version {activeSentVersion.version} PDF
              </button>
              <button
                type="button"
                onClick={() => setResponseMode("ACCEPTED")}
                className="inline-flex items-center gap-1.5 rounded-control bg-success px-3 py-2 text-xs font-bold text-accent-fg"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Customer Accepted
              </button>
              <button
                type="button"
                onClick={() => setResponseMode("REJECTED")}
                className="inline-flex items-center gap-1.5 rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-bold text-danger"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden /> Customer Rejected
              </button>
              {quotation.leadId && (
                <Link
                  href={`${leadPath}/${quotation.leadId}#follow-ups`}
                  className="rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg"
                >
                  Follow-up Later
                </Link>
              )}
            </>
          )}
          {acceptedVersion && !convertedVersion?.convertedWorkId && (
            isAdmin ? (
              <button
                type="button"
                onClick={() => setConvertOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg"
              >
                <Workflow className="h-3.5 w-3.5" aria-hidden />
                {acceptedVersion.customerDecisionVerificationStatus === "VERIFIED" ? "Assign Work" : "Confirm Acceptance & Assign Work"}
              </button>
            ) : (
              <p className="rounded-control bg-warning-soft px-3 py-2 text-xs font-bold text-warning">
                Awaiting Work Assignment
              </p>
            )
          )}
        </div>

        {customerFacingVersion && customerFacingVersion.version !== quotation.version && (
          <p role="status" className="mt-3 rounded-control border border-info/30 bg-info-soft/30 px-3 py-2 text-xs font-semibold text-fg">
            Version {customerFacingVersion.version} is {acceptedVersion ? "accepted" : "sent to the customer"}; version {quotation.version} is currently {quotation.status.toLowerCase().replaceAll("_", " ")}.
          </p>
        )}

        {/* Work Order Assignment & Conversion Status */}
        {convertedVersion?.convertedWorkId ? (
          <div className="mt-4 space-y-3 rounded-card border border-success/30 bg-success-soft p-4 text-sm text-success">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Converted to Work Order {convertedVersion.convertedWorkSummary?.code || convertedVersion.convertedWorkCode || ""}
                  {convertedVersion.convertedAt ? ` on ${formatDateTime(convertedVersion.convertedAt)}` : ""}
                </span>
              </div>
              {isAdmin ? (
                <Link
                  href={`/master-admin/work/${convertedVersion.convertedWorkId}`}
                  className="inline-flex items-center gap-1.5 rounded-control bg-success px-3.5 py-1.5 text-xs font-bold text-accent-fg transition-opacity hover:opacity-90"
                >
                  View Work Order →
                </Link>
              ) : convertedVersion.convertedWorkSummary?.canEmployeeOpen ? (
                <Link
                  href={`/employee/tasks/${convertedVersion.convertedWorkSummary.code || convertedVersion.convertedWorkId}`}
                  className="inline-flex items-center gap-1.5 rounded-control bg-success px-3.5 py-1.5 text-xs font-bold text-accent-fg transition-opacity hover:opacity-90"
                >
                  View Work Order →
                </Link>
              ) : (
                <span className="rounded-control border border-success/30 bg-surface/70 px-2.5 py-1 text-xs font-semibold text-fg">
                  Linked Work Order Summary
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 border-t border-success/20 pt-3 text-xs text-fg sm:grid-cols-5">
              <div>
                <p className="label-caps text-[10px]">Work Order Code</p>
                <p className="mt-0.5 font-num font-bold">
                  {convertedVersion.convertedWorkSummary?.code || convertedVersion.convertedWorkCode || "—"}
                </p>
              </div>
              <div>
                <p className="label-caps text-[10px]">Assigned Employee</p>
                <p className="mt-0.5 font-semibold">
                  {convertedVersion.convertedWorkSummary?.assignedEmployeeName || "Assigned"}
                </p>
              </div>
              <div>
                <p className="label-caps text-[10px]">Service</p>
                <p className="mt-0.5 truncate font-medium">
                  {convertedVersion.convertedWorkSummary?.service || "As quoted"}
                </p>
              </div>
              <div>
                <p className="label-caps text-[10px]">Deadline</p>
                <p className="mt-0.5 font-num font-semibold">
                  {convertedVersion.convertedWorkSummary?.deadline
                    ? formatDate(convertedVersion.convertedWorkSummary.deadline)
                    : "—"}
                </p>
              </div>
              <div>
                <p className="label-caps text-[10px]">Current Status</p>
                <p className="mt-0.5 font-bold uppercase">
                  {(convertedVersion.convertedWorkSummary?.status || "ASSIGNED").replaceAll("_", " ")}
                </p>
              </div>
            </div>
          </div>
        ) : (acceptedVersion || quotation.status !== "DRAFT") && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card border p-4 ${
              canConvertToWork
                ? "border-accent/30 bg-accent-soft"
                : ["REJECTED", "EXPIRED"].includes(quotation.status)
                  ? "border-danger/30 bg-danger-soft/50"
                  : "border-border bg-surface-2/60"
            }`}
          >
            <div>
              <p className="text-sm font-bold text-fg">Work Order Assignment</p>
              <p className="mt-0.5 text-xs text-muted">
                {canConvertToWork
                  ? `Customer acceptance for v${acceptedVersion?.version ?? quotation.version} is recorded. Confirm it and assign an active Execution Employee without leaving this page.`
                  : ["REJECTED", "EXPIRED"].includes(quotation.status)
                    ? "Conversion blocked: rejected or expired quotations cannot be converted into a Work Order."
                    : quotation.approvalStatus !== "APPROVED"
                      ? "Master Admin approval is required before Work Order assignment becomes available."
                      : pendingAdminVerification
                        ? "Awaiting Customer Acceptance Verification by Master Admin before assigning Work."
                        : "Awaiting Customer Acceptance — Work Order is created only after documented customer acceptance is verified."}
              </p>
            </div>
          </div>
        )}

        {/* Pending Admin Verification Banner */}
        {pendingAdminVerification && (
          <div className="mt-4 space-y-3 rounded-card border border-warning/30 bg-warning-soft p-4">
            <div className="flex items-start gap-2.5 text-warning">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <p className="text-sm font-bold">
                      {isAdmin
                        ? `Customer acceptance for v${acceptedVersion?.version ?? quotation.version} is awaiting verification`
                        : `Acceptance for v${acceptedVersion?.version ?? quotation.version} is awaiting Master Admin verification`}
                </p>
                <p className="mt-0.5 text-xs">
                  Confirm the accepted version and assign the execution employee in one step.
                </p>
              </div>
            </div>
          </div>
        )}

      {/* Commercial Confirmation & Purchase Order */}
      {acceptedVersion && (
        <CommercialConfirmationSection
          quotation={quotation}
          audience={audience}
          onUpdated={(nextQuote) => {
            if (nextQuote) setQuotation(nextQuote);
          }}
        />
      )}

      {/* Lead Scope, Deliverables & Terms (if any) */}

        {(expiresSoon || (quotation.status === "SENT" && isExpiredByDate)) && (
          <p
            className={`mt-4 rounded-control border p-3 text-xs font-semibold ${
              isExpiredByDate
                ? "border-danger/30 bg-danger-soft text-danger"
                : "border-warning/30 bg-warning-soft text-warning"
            }`}
          >
            {isExpiredByDate
              ? "This sent quotation has passed its validity date. Admin may record it as expired."
              : "This sent quotation expires within 7 days."}
          </p>
        )}

        {quotation.revisionReason && (
          <div className="mt-4 space-y-1 rounded-control border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
            <p>
              <strong>Revision requested:</strong> {quotation.revisionReason}
            </p>
            {quotation.changeRequestDetails && (
              <p className="text-xs">
                {quotation.changeRequestDetails.requestedAmountPaise
                  ? `Customer target budget: ${formatPaise(quotation.changeRequestDetails.requestedAmountPaise)} · `
                  : ""}
                {quotation.changeRequestDetails.followUpDate
                  ? `Follow-up planned: ${formatQuotationDate(quotation.changeRequestDetails.followUpDate)}`
                  : ""}
              </p>
            )}
          </div>
        )}

        {(quotation.rejectionReason || (quotation.status === "REJECTED" && quotation.rejectionType === "CUSTOMER")) && (
          <p className="mt-4 rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            <strong>{quotation.rejectionType === "CUSTOMER" ? "Customer response:" : "Approval decision:"}</strong>{" "}
            {quotation.rejectionType === "CUSTOMER"
              ? `[${customerRejectionLabel(quotation.rejectionCategory)}] ${quotation.rejectionReason || "Not Recorded"}`
              : `${quotation.rejectionCategory ? `[${quotation.rejectionCategory}] ` : ""}${quotation.rejectionReason || ""}`}
          </p>
        )}

        {quotation.customerDecision && (
          <p className="mt-3 text-xs text-muted">
            Customer {quotation.customerDecision.outcome.toLowerCase().replaceAll("_", " ")} recorded{" "}
            {formatDateTime(quotation.customerDecision.decidedAt)}
            {quotation.customerDecision.recordedByName ? ` by ${quotation.customerDecision.recordedByName}` : ""}
            {quotation.customerDecision.note ? ` · ${quotation.customerDecision.note}` : ""}.
            {quotation.customerDecisionVerifiedAt &&
              ` Verified by ${quotation.customerDecisionVerifiedByName || "Master Admin"} on ${formatDateTime(quotation.customerDecisionVerifiedAt)}.`}
          </p>
        )}

        {quotation.approvedAt && (
          <p className="mt-2 flex items-center gap-2 text-xs text-success">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden /> Approved by{" "}
            {quotation.approvedByName || "Master Admin"} on {formatDateTime(quotation.approvedAt)}.
          </p>
        )}

        {quotation.sentAt && (
          <p className="mt-2 flex items-center gap-2 text-xs text-info">
            <Send className="h-4 w-4 shrink-0" aria-hidden /> Sent by{" "}
            {quotation.sentByName || "Team Member"} via {quotation.sentMethod?.replaceAll("_", " ")} on{" "}
            {formatDateTime(quotation.sentAt)}
            {quotation.sentReference ? ` (${quotation.sentReference})` : ""}
            {quotation.sentNote ? ` · ${quotation.sentNote}` : ""}.
          </p>
        )}
      </section>

      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3.5 text-sm text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-card border border-success/30 bg-success-soft p-3.5 text-sm text-success">
          {notice}
        </p>
      )}

      {/* Editable Draft OR Admin Pre-Approval Edit */}
      {((isEditable(quotation) && draftEditorOpen) || (isAdmin && quotation.status === "PENDING_APPROVAL" && adminEditing)) && (
        <QuotationEditor
          audience={audience}
          initialQuotation={quotation}
          onSaved={(updated) => {
            setQuotation(updated);
            setAdminEditing(false);
          }}
          onCancel={adminEditing ? () => setAdminEditing(false) : undefined}
        />
      )}

      {/* Workflow Actions Card */}
      {(quotation.status !== "DRAFT" || canStartRevision) && (
        <section className="space-y-4 rounded-card border border-border bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-fg">Workflow actions</h3>
            {isAdmin && quotation.status === "PENDING_APPROVAL" && !adminEditing && (
              <button
                type="button"
                onClick={() => setAdminEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:border-accent"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit quotation before approving
              </button>
            )}
          </div>

          {/* Master Admin Internal Approval */}
          {isAdmin && quotation.status === "PENDING_APPROVAL" && (
            <div className="space-y-3 rounded-control border border-border bg-surface-2/40 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                Internal Master Admin Approval Decision
              </p>
              <label className="block text-xs font-semibold text-muted">
                Decision reason (required to reject or request changes)
                <input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Enter approval remarks, revision feedback, or rejection reason..."
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={working}
                  onClick={() =>
                    void runAction("approve", (key) => approveQuotation(quotation.id, key), "Approved quotation")
                  }
                  className="inline-flex items-center gap-2 rounded-control bg-success px-4 py-2 text-xs font-bold text-accent-fg hover:opacity-90 disabled:opacity-50"
                >
                  {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Approve quotation
                </button>
                <button
                  type="button"
                  disabled={working || !reason.trim()}
                  onClick={() =>
                    void runAction(
                      "request_revision",
                      (key) => requestQuotationRevision(quotation.id, reason, key),
                      "Requested revision"
                    )
                  }
                  className="rounded-control border border-warning/40 bg-warning-soft px-4 py-2 text-xs font-bold text-warning disabled:opacity-50"
                >
                  Request revision
                </button>
                <button
                  type="button"
                  disabled={working || !reason.trim()}
                  onClick={() =>
                    void runAction(
                      "reject_approval",
                      (key) => rejectQuotation(quotation.id, reason, key),
                      "Rejected quotation"
                    )
                  }
                  className="rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-xs font-bold text-danger disabled:opacity-50"
                >
                  Reject approval
                </button>
              </div>
            </div>
          )}

          {/* Employee & Admin: Send Approved Quotation to Customer */}
          {quotation.status === "APPROVED" && (
            <details className="rounded-control border border-accent/25 bg-accent-soft/20 p-4">
              <summary className="cursor-pointer text-sm font-bold text-fg">
                Ready to send the approved quotation to the customer
              </summary>
              <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-fg">Ready to Send to Customer</p>
                  <p className="text-xs text-muted">
                    Download the approved PDF below, deliver it to the customer, then record the manual send log here.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={working || isExpiredByDate}
                    onClick={() => {
                      const serviceSummary =
                        quotation.lineItems.map((i) => i.serviceName).filter(Boolean).join(", ") ||
                        quotation.title ||
                        "Services";
                      const customerName = quotation.clientDetails?.name || quotation.clientDetails?.company || "Client";
                      setEmailTo(quotation.clientDetails?.email || "");
                      setEmailSubject(`Quotation ${quotation.quotationNumber} (v${quotation.version}) — ${serviceSummary}`);
                      setEmailMessage(`Dear ${customerName},\n\nPlease find attached your approved quotation ${quotation.quotationNumber} for ${serviceSummary}.`);
                      setEmailAttachPdf(true);
                      setEmailModalOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-control bg-fg px-3 py-1.5 text-xs font-bold text-bg transition-colors hover:opacity-90 disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden /> Send Quotation via Email
                  </button>
                  <button
                    type="button"
                    disabled={pdfLoading || !canOpenSelectedPdf}
                    onClick={() => void loadPdf(quotation.version, true)}
                    className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden /> Download Approved PDF
                  </button>
                </div>
              </div>
              {emailModalOpen && (
                <div className="space-y-3 rounded-control border border-border bg-surface p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wide text-fg">Email Quotation to Customer</p>
                    <button type="button" onClick={() => setEmailModalOpen(false)} className="text-xs font-semibold text-muted hover:text-fg">Close</button>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="text-xs font-semibold text-muted">
                      Recipient Email *
                      <input
                        type="email"
                        value={emailTo}
                        onChange={(e) => setEmailTo(e.target.value)}
                        placeholder="client@company.com"
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted">
                      Email Subject
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                  </div>
                  <label className="block text-xs font-semibold text-muted">
                    Message to Customer
                    <textarea
                      rows={3}
                      value={emailMessage}
                      onChange={(e) => setEmailMessage(e.target.value)}
                      className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                    />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-fg">
                      <input
                        type="checkbox"
                        checked={emailAttachPdf}
                        onChange={(e) => setEmailAttachPdf(e.target.checked)}
                        className="h-4 w-4 rounded accent-accent"
                      />
                      Attach Approved Quotation PDF (v{quotation.version})
                    </label>
                    <button
                      type="button"
                      disabled={working || !emailTo.trim()}
                      onClick={async () => {
                        setWorking(true);
                        setError("");
                        setNotice("");
                        try {
                          await sendQuotationViaEmail(quotation.id, {
                            recipientEmail: emailTo.trim(),
                            subject: emailSubject.trim() || undefined,
                            message: emailMessage.trim() || undefined,
                            attachPdf: emailAttachPdf,
                          });
                          const refreshed = await getQuotation(quotation.id);
                          if (refreshed) setQuotation(refreshed);
                          setEmailModalOpen(false);
                          setNotice(`Quotation emailed to ${emailTo.trim()} and marked as SENT.`);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Could not send quotation email.");
                        } finally {
                          setWorking(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
                    >
                      {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      Dispatch Email Now
                    </button>
                  </div>
                </div>
              )}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="text-xs font-semibold text-muted">
                  Send method *
                  <select
                    value={sentMethod}
                    onChange={(event) => setSentMethod(event.target.value as NonNullable<Quotation["sentMethod"]>)}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  >
                    <option value="EMAIL">Email</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="IN_PERSON">In person</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-muted">
                  Recipient / reference (optional)
                  <input
                    type="text"
                    maxLength={300}
                    value={sentReference}
                    onChange={(e) => setSentReference(e.target.value)}
                    placeholder="Phone, email address or contact"
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  />
                </label>
                <label className="text-xs font-semibold text-muted">
                  Delivery notes (optional)
                  <input
                    type="text"
                    maxLength={1500}
                    value={sentNote}
                    onChange={(e) => setSentNote(e.target.value)}
                    placeholder="Shared quote & timeline..."
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={working || isExpiredByDate}
                onClick={() =>
                  void runAction(
                    "mark_sent",
                    (key) =>
                      recordQuotationSent(
                        quotation.id,
                        {
                          sentMethod,
                          sentReference: sentReference.trim(),
                          sentNote: sentNote.trim(),
                        },
                        key
                      ),
                    "Recorded sent to customer"
                  )
                }
                className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden /> Record as Sent to Customer
              </button>
              </div>
            </details>
          )}

          {/* Employee & Admin: Record Customer Response after Sent */}
          {quotation.status === "SENT" && (
            <details className="rounded-control border border-border bg-surface-2/40 p-4">
              <summary className="cursor-pointer text-sm font-bold text-fg">
                More response options (including requested changes)
              </summary>
              <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-fg">Record Customer Decision</p>
                  <p className="text-xs text-muted">
                    {isAdmin
                      ? "Documented acceptance unlocks Work Order conversion while preserving internal approval history."
                      : "Report the customer's response. Customer acceptance requires Master Admin verification before Work Order conversion."}
                  </p>
                </div>
                {isAdmin && isExpiredByDate && (
                  <button
                    type="button"
                    disabled={working}
                    onClick={() =>
                      void runAction("expire", (key) => expireQuotation(quotation.id, key), "Marked quotation expired")
                    }
                    className="rounded-control border border-danger/40 bg-danger-soft px-3 py-1.5 text-xs font-bold text-danger"
                  >
                    Mark expired
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "ACCEPTED", label: "Customer Accepted" },
                    { id: "CHANGES_REQUESTED", label: "Customer Requested Changes" },
                    { id: "REJECTED", label: "Customer Rejected" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDecisionMode(tab.id)}
                    className={`rounded-control border px-3 py-1.5 text-xs font-bold transition-colors ${
                      decisionMode === tab.id
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-border bg-surface text-fg hover:bg-surface-2"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted">
                  Confirmation channel / evidence *
                  <select
                    value={evidenceType}
                    onChange={(event) => setEvidenceType(event.target.value as CustomerDecisionEvidenceType)}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  >
                    {EVIDENCE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-muted">
                  Reference ID / email subject / PO #
                  <input
                    value={evidenceReference}
                    onChange={(event) => setEvidenceReference(event.target.value)}
                    placeholder="e.g. WhatsApp message date, PO ref, mail thread"
                    maxLength={300}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  />
                </label>

                {decisionMode === "CHANGES_REQUESTED" && (
                  <>
                    <label className="text-xs font-semibold text-muted">
                      Requested customer budget (INR, optional)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={requestedAmountInput}
                        onChange={(e) => setRequestedAmountInput(e.target.value)}
                        placeholder="e.g. 42000"
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted">
                      Follow-up date (optional)
                      <input
                        type="date"
                        value={changeFollowUpDate}
                        onChange={(e) => setChangeFollowUpDate(e.target.value)}
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted sm:col-span-2">
                      Requested changes / negotiation notes *
                      <textarea
                        rows={2}
                        maxLength={3000}
                        value={requestedChanges}
                        onChange={(e) => setRequestedChanges(e.target.value)}
                        placeholder="Specify discount, scope modification, or timeline changes customer asked for..."
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                  </>
                )}

                {decisionMode === "REJECTED" && (
                  <>
                    <label className="text-xs font-semibold text-muted">
                      Rejection category *
                      <select
                        required
                        value={rejectionCategory}
                        onChange={(e) => setRejectionCategory(e.target.value)}
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      >
                        <option value="">Select rejection category…</option>
                        {CUSTOMER_REJECTION_CATEGORIES.map((cat) => (
                          <option key={cat.code} value={cat.code}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-muted">
                      Customer decision date *
                      <input
                        type="date"
                        required
                        value={decisionDate}
                        onChange={(e) => setDecisionDate(e.target.value)}
                        className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </label>
                  </>
                )}

                <label className="text-xs font-semibold text-muted sm:col-span-2">
                  {decisionMode === "REJECTED"
                    ? "Detailed customer rejection remarks * (min 5 characters)"
                    : "Decision remarks / customer comments"}
                  <input
                    value={reason}
                    required={decisionMode === "REJECTED"}
                    minLength={decisionMode === "REJECTED" ? 5 : undefined}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder={
                      decisionMode === "REJECTED"
                        ? "Required: specify customer's rejection reason for v" + quotation.version
                        : "Summary of customer conversation or confirmation note..."
                    }
                    maxLength={2000}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={
                  working ||
                  (decisionMode === "REJECTED" &&
                    (!rejectionCategory || reason.trim().length < 5 || !decisionDate))
                }
                onClick={() => void handleSubmitCustomerDecision()}
                className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {decisionMode === "ACCEPTED"
                  ? isAdmin
                    ? "Confirm Customer Acceptance"
                    : "Report Customer Acceptance"
                  : decisionMode === "CHANGES_REQUESTED"
                    ? "Record Change Request"
                    : "Record Customer Rejection"}
              </button>
              </div>
            </details>
          )}

          {/* Revision & Deal Closure Shortcuts */}
          {canStartRevision && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={working}
                onClick={() =>
                  void runAction(
                    "revise",
                    (key) => startQuotationRevision(quotation.id, key),
                    "Created revised draft quotation"
                  )
                }
                className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Create Revised Quotation (v{quotation.version + 1})
              </button>

              {quotation.status === "REJECTED" && quotation.leadId && (
                <Link
                  href={`${leadPath}/${quotation.leadId}#quotations`}
                  className="inline-flex items-center gap-1.5 rounded-control border border-danger/30 bg-danger-soft px-3.5 py-2 text-xs font-bold text-danger hover:opacity-90"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden /> Request / Review Deal Closure on Lead
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {/* Scope, Deliverables & Commercial Terms */}
      {hasScopeOrTermsDetails && (
        <details className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-extrabold text-fg">
            Scope, deliverables &amp; commercial terms
          </summary>
          <dl className="grid gap-4 text-xs sm:grid-cols-2">
            {quotation.scopeOfWork && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Scope of work</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-fg">{quotation.scopeOfWork}</dd>
              </div>
            )}
            {quotation.deliverables && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Deliverables</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-fg">{quotation.deliverables}</dd>
              </div>
            )}
            {quotation.estimatedTimeline && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Estimated timeline</dt>
                <dd className="mt-1 text-sm font-semibold text-fg">{quotation.estimatedTimeline}</dd>
              </div>
            )}
            {quotation.exclusions && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Exclusions</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-fg">{quotation.exclusions}</dd>
              </div>
            )}
            {quotation.advancePaymentType && quotation.advancePaymentType !== "NONE" && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Advance payment</dt>
                <dd className="mt-1 font-num text-sm font-semibold text-fg">{advanceSummary(quotation)}</dd>
              </div>
            )}
            {quotation.paymentMilestones && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Payment milestones</dt>
                <dd className="mt-1 text-sm text-fg">{quotation.paymentMilestones}</dd>
              </div>
            )}
            {quotation.paymentTerms && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Payment terms</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-fg">{quotation.paymentTerms}</dd>
              </div>
            )}
            {quotation.termsAndConditions && (
              <div>
                <dt className="font-bold uppercase tracking-wider text-muted">Terms &amp; conditions</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-fg">{quotation.termsAndConditions}</dd>
              </div>
            )}
          </dl>
        </details>
      )}

      {/* Line Items & Pricing Summary */}
      <details className="overflow-hidden rounded-card border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-extrabold text-fg">
          Line items &amp; pricing · {quotation.lineItems.length} items
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Service / Item</th>
                <th className="px-4 py-3 font-semibold">Qty</th>
                <th className="px-4 py-3 text-right font-semibold">Rate</th>
                <th className="px-4 py-3 text-right font-semibold">Discount</th>
                <th className="px-4 py-3 text-right font-semibold">Tax / GST</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {quotation.lineItems.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <p className="font-bold text-fg">{item.serviceName}</p>
                    {item.description && <p className="mt-0.5 text-muted">{item.description}</p>}
                  </td>
                  <td className="px-4 py-3 font-num text-fg">
                    {(item.quantityMilli / 1000).toFixed(3).replace(/\.?0+$/, "")} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-num text-fg">{formatPaise(item.unitRatePaise)}</td>
                  <td className="px-4 py-3 text-right font-num text-muted">{formatPaise(item.discountPaise)}</td>
                  <td className="px-4 py-3 text-right font-num text-muted">{formatPaise(item.taxPaise)}</td>
                  <td className="px-4 py-3 text-right font-num font-bold text-fg">{formatPaise(item.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="ml-auto max-w-sm space-y-2 border-t border-border p-4 text-xs sm:p-5">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Subtotal</dt>
            <dd className="font-num font-semibold text-fg">{formatPaise(quotation.totals.subtotalPaise)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Discount</dt>
            <dd className="font-num font-semibold text-fg">− {formatPaise(quotation.totals.discountPaise)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Tax / GST</dt>
            <dd className="font-num font-semibold text-fg">{formatPaise(quotation.totals.taxPaise)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-border pt-3 text-sm">
            <dt className="font-bold text-fg">Grand total</dt>
            <dd className="font-num font-extrabold text-fg">{formatPaise(quotation.totals.grandTotalPaise)}</dd>
          </div>
        </dl>
      </details>

      {quotation.internalNotes && isAdmin && (
        <section className="rounded-card border border-warning/30 bg-warning-soft p-4">
          <h3 className="text-xs font-bold uppercase text-warning">Internal notes</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm text-fg">{quotation.internalNotes}</p>
        </section>
      )}

      {/* PDF Preview */}
      <details className="rounded-card border border-border bg-surface p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-extrabold text-fg">PDF preview</summary>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="mt-1 text-xs text-muted">
              Generated on demand from an approved immutable version. No PDF is stored in temporary or public storage.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {quotation.versions.length > 0 && (
              <select
                aria-label="PDF version"
                value={pdfVersion}
                onChange={(event) => setPdfVersion(Number(event.target.value))}
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
              >
                {[quotation.version, ...quotation.versions.map((version) => version.version)]
                  .sort((a, b) => b - a)
                  .map((version) => (
                    <option key={version} value={version}>
                      Version {version}
                    </option>
                  ))}
              </select>
            )}
            <button
              type="button"
              disabled={pdfLoading || !canOpenSelectedPdf}
              onClick={() => void loadPdf(pdfVersion)}
              className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
            >
              {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />} Preview
            </button>
            <button
              type="button"
              disabled={pdfLoading || !canOpenSelectedPdf}
              onClick={() => void loadPdf(pdfVersion, true)}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <ArrowDownToLine className="h-4 w-4" aria-hidden /> Download
            </button>
          </div>
        </div>
        {!canOpenSelectedPdf && (
          <p className="mt-3 text-xs text-warning">Official PDFs are available only for versions that were approved.</p>
        )}
        {pdfUrl && (
          <iframe
            title={`${quotation.quotationNumber} PDF preview`}
            src={pdfUrl}
            className="mt-4 h-[70vh] w-full rounded-control border border-border"
          />
        )}
      </details>

      {quotation.versions.length > 0 && (
        <details className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-extrabold text-fg">Immutable version history</summary>
          <ol className="mt-3 divide-y divide-border">
            {[...quotation.versions]
              .sort((a, b) => b.version - a.version)
              .map((version) => (
                <li key={version.version} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-bold text-fg">
                      Version {version.version} · {version.status.replaceAll("_", " ")}
                      {version.title ? ` — ${version.title}` : ""}
                    </p>
                    <p className="mt-1 font-num text-xs text-muted">
                      Captured {formatDate(version.capturedAt)} · {formatPaise(version.totals.grandTotalPaise)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfVersion(version.version);
                      void loadPdf(version.version);
                    }}
                    disabled={pdfLoading}
                    className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
                  >
                    Preview version
                  </button>
                </li>
              ))}
          </ol>
        </details>
      )}

      {Boolean(quotation.customerDecisionHistory?.length) && (
        <details className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-extrabold text-fg">Customer decision history</summary>
          <ol className="mt-3 divide-y divide-border">
            {[...(quotation.customerDecisionHistory ?? [])].reverse().map((decision, idx) => (
              <li key={`${decision.decidedAt}-${idx}`} className="py-3 text-xs first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-fg">
                    {decision.outcome.replaceAll("_", " ")} · v{decision.quotationVersion ?? quotation.version}
                    {decision.evidenceType ? ` · ${decision.evidenceType.replaceAll("_", " ")}` : ""}
                  </span>
                  <span className="font-num text-muted">{formatDateTime(decision.decidedAt)}</span>
                </div>
                {(decision.evidenceReference || decision.note || decision.recordedByName) && (
                  <p className="mt-1 text-muted">
                    {[
                      decision.recordedByName ? `Recorded by ${decision.recordedByName}` : "",
                      decision.evidenceReference,
                      decision.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}

      <details className="rounded-card border border-border bg-surface p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-extrabold text-fg">Approval and audit history</summary>
        {!quotation.history.length ? (
          <p className="mt-3 text-sm text-muted">No history available.</p>
        ) : (
          <ol className="mt-3 divide-y divide-border">
            {[...quotation.history].reverse().map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-semibold text-fg">
                    {entry.action.replaceAll("_", " ")} · v{entry.version}
                  </p>
                  <p className="font-num text-xs text-muted">{formatDateTime(entry.at)}</p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {entry.actorName}
                  {entry.note ? ` · ${entry.note}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </details>

      {isAdmin && convertOpen && (
        <ConvertToWorkModal
          open={convertOpen}
          onClose={() => setConvertOpen(false)}
          quotation={quotation}
          acceptedVersion={acceptedVersion ?? undefined}
          onConverted={async (result) => {
            setQuotation(result.quotation);
            const fresh = await getQuotation(result.quotation.id).catch(() => null);
            if (fresh) setQuotation(fresh);
            setNotice(`Work Order ${result.work.code ?? result.work.id} created and assigned successfully.`);
            window.dispatchEvent(new CustomEvent("crm-work-updated", { detail: result }));
          }}
        />
      )}
      {responseMode && activeSentVersion && (
        <CustomerResponseModal
          open
          onClose={() => setResponseMode(null)}
          quotation={quotation}
          version={activeSentVersion.version}
          audience={isAdmin ? "admin" : "employee"}
          decision={responseMode}
          onSaved={(updated) => {
            setQuotation(updated);
            setNotice(`Customer ${responseMode === "ACCEPTED" ? "acceptance" : "rejection"} recorded for v${activeSentVersion.version}.`);
          }}
        />
      )}
    </div>
  );
}
