"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Loader2,
  Paperclip,
  Pencil,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import {
  advanceStateLabel,
  advanceStateTone,
  correctPurchaseOrder,
  downloadPrivatePoFile,
  getCommercialPolicy,
  getQuotationCommercialContext,
  markPoNotRequired,
  policyModeLabel,
  poStatusLabel,
  poStatusTone,
  requestPoChanges,
  saveCommercialPolicy,
  submitPurchaseOrder,
  uploadPoAttachments,
  verifyPurchaseOrder,
  type CommercialPolicyMode,
  type CommercialReadiness,
  type PoAttachmentSnapshot,
  type PurchaseOrderStatus,
  type QuotationCommercialContext,
} from "@/lib/api/purchaseOrders";
import {
  formatPaise,
  formatQuotationDate,
  getAcceptedQuotationVersion,
  getQuotation,
  parseRupeesToPaise,
  type Quotation,
} from "@/lib/api/quotations";
import { formatDateTime } from "@/lib/format";
import { useLiveRefreshKey } from "@/lib/live-sync";

const inputClass =
  "mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent";

function toDateInput(value?: string): string {
  if (!value) return "";
  return value.slice(0, 10);
}

function paiseToRupeesInput(paise?: number | null): string {
  if (paise == null) return "";
  return (paise / 100).toFixed(2).replace(/\.00$/, "");
}

export function CommercialConfirmationSection({
  quotation,
  audience,
  onUpdated,
}: {
  quotation: Quotation;
  audience: "admin" | "employee";
  onUpdated?: (updatedQuotation?: Quotation, readiness?: CommercialReadiness | null) => void;
}) {
  const acceptedVersion = getAcceptedQuotationVersion(quotation);
  const acceptedVersionNum = acceptedVersion?.version ?? quotation.version;
  const isAdmin = audience === "admin";

  const [context, setContext] = useState<QuotationCommercialContext | null>(
    quotation.commercialContext ?? null
  );
  const [policyMode, setPolicyMode] = useState<CommercialPolicyMode>(
    quotation.commercialContext?.readiness?.policyMode ?? "NEITHER_REQUIRED"
  );
  const [loading, setLoading] = useState(!quotation.commercialContext);
  const [saving, setSaving] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [downloadingFileId, setDownloadingFileId] = useState("");

  // Active sub-form panel
  const [panel, setPanel] = useState<
    "none" | "submit" | "verify" | "changes" | "not_required" | "correct" | "policy"
  >("none");

  // Form fields
  const [poNumber, setPoNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedReceiptDate, setExpectedReceiptDate] = useState("");
  const [poAmountRupees, setPoAmountRupees] = useState("");
  const [customerReference, setCustomerReference] = useState("");
  const [customerContactPerson, setCustomerContactPerson] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitAs, setSubmitAs] = useState<"UNDER_VERIFICATION" | "RECEIVED">("UNDER_VERIFICATION");
  const [verificationRemarks, setVerificationRemarks] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const [correctStatus, setCorrectStatus] = useState<PurchaseOrderStatus>("VERIFIED");
  const [attachments, setAttachments] = useState<PoAttachmentSnapshot[]>(
    quotation.commercialContext?.purchaseOrder?.attachmentSnapshots ?? []
  );

  const actionKeyRef = useRef<string | null>(null);
  const onUpdatedRef = useRef(onUpdated);
  const liveKey = useLiveRefreshKey(["purchase-orders", "payments", "quotations", "settings"], {
    enabled: panel === "none",
  });
  useEffect(() => {
    onUpdatedRef.current = onUpdated;
  }, [onUpdated]);

  useEffect(() => {
    if (!acceptedVersion) return;
    let active = true;
    const tasks: Array<Promise<void>> = [
      getQuotationCommercialContext(quotation.id, acceptedVersionNum)
        .then((next) => {
          if (!active) return;
          setContext(next);
          if (next.readiness?.policyMode) setPolicyMode(next.readiness.policyMode);
          setAttachments(next.purchaseOrder?.attachmentSnapshots ?? []);
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : "Could not load Purchase Order details.");
        })
        .finally(() => {
          if (active) setLoading(false);
        }),
    ];
    if (isAdmin) {
      tasks.push(
        getCommercialPolicy()
          .then((res) => {
            if (active && res?.mode) setPolicyMode(res.mode);
          })
          .catch(() => undefined)
      );
    }
    void Promise.all(tasks);
    return () => {
      active = false;
    };
  }, [acceptedVersion, acceptedVersionNum, isAdmin, quotation.id, liveKey]);

  if (!acceptedVersion) return null;

  const po = context?.purchaseOrder ?? null;
  const advanceSummary = context?.advanceSummary ?? null;
  const readiness = context?.readiness ?? null;
  const effectiveStatus: PurchaseOrderStatus = po?.status ?? "PENDING";

  function hydrateFormFromPo() {
    setError("");
    setNotice("");
    setPoNumber(po?.poNumber ?? "");
    setReceivedDate(toDateInput(po?.receivedDate) || new Date().toISOString().slice(0, 10));
    setExpectedReceiptDate(toDateInput(po?.expectedReceiptDate));
    setPoAmountRupees(paiseToRupeesInput(po?.poAmountPaise));
    setCustomerReference(po?.customerReference ?? "");
    setCustomerContactPerson(po?.customerContactPerson ?? "");
    setRemarks(po?.remarks ?? "");
    setVerificationRemarks(po?.verificationRemarks ?? "");
    setReasonNote("");
    setCorrectStatus(effectiveStatus === "NOT_REQUIRED" ? "NOT_REQUIRED" : "VERIFIED");
    setAttachments(po?.attachmentSnapshots ?? []);
  }

  async function syncParentQuotation(nextContext: QuotationCommercialContext) {
    setContext(nextContext);
    setAttachments(nextContext.purchaseOrder?.attachmentSnapshots ?? []);
    if (nextContext.readiness?.policyMode) setPolicyMode(nextContext.readiness.policyMode);
    try {
      const freshQuote = await getQuotation(quotation.id);
      onUpdatedRef.current?.(freshQuote, nextContext.readiness);
    } catch {
      onUpdatedRef.current?.(undefined, nextContext.readiness);
    }
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length) return;
    setError("");
    setUploadingFiles(true);
    try {
      const uploaded = await uploadPoAttachments(quotation.id, selected);
      setAttachments((prev) => {
        const seen = new Set(prev.map((item) => item.fileAssetId));
        const added: PoAttachmentSnapshot[] = uploaded
          .filter((file) => !seen.has(file.id))
          .map((file) => ({
            fileAssetId: file.id,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size,
            url: file.url,
            uploadedBy: file.uploadedBy,
            uploadedAt: file.uploadedAt,
          }));
        return [...prev, ...added];
      });
      setNotice(`${uploaded.length} private PO file${uploaded.length > 1 ? "s" : ""} attached.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload PO attachment.");
    } finally {
      setUploadingFiles(false);
    }
  }

  function removePendingAttachment(fileAssetId: string) {
    setAttachments((prev) => prev.filter((item) => item.fileAssetId !== fileAssetId));
  }

  async function handleDownloadFile(att: PoAttachmentSnapshot) {
    setError("");
    setDownloadingFileId(att.fileAssetId);
    try {
      const blob = await downloadPrivatePoFile(att.fileAssetId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = att.name || "purchase-order";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download PO document.");
    } finally {
      setDownloadingFileId("");
    }
  }

  function parsedOptionalAmountPaise(): { valid: boolean; value?: number } {
    const trimmed = poAmountRupees.trim();
    if (!trimmed) return { valid: true, value: undefined };
    const parsed = parseRupeesToPaise(trimmed);
    if (parsed == null) return { valid: false };
    return { valid: true, value: parsed };
  }

  async function handleEmployeeSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (!poNumber.trim() || !receivedDate) {
      setError("PO number and received date are required.");
      return;
    }
    const amt = parsedOptionalAmountPaise();
    if (!amt.valid) {
      setError("Enter a valid PO amount in INR (up to 2 decimal places).");
      return;
    }
    setSaving(true);
    try {
      actionKeyRef.current ??= crypto.randomUUID();
      const next = await submitPurchaseOrder(
        quotation.id,
        {
          version: acceptedVersionNum,
          status: submitAs,
          poNumber: poNumber.trim(),
          receivedDate,
          expectedReceiptDate: expectedReceiptDate || undefined,
          poAmountPaise: amt.value,
          customerReference: customerReference.trim(),
          customerContactPerson: customerContactPerson.trim(),
          remarks: remarks.trim(),
          fileIds: attachments.map((item) => item.fileAssetId),
        },
        actionKeyRef.current
      );
      actionKeyRef.current = null;
      await syncParentQuotation(next);
      setPanel("none");
      setNotice(
        submitAs === "UNDER_VERIFICATION"
          ? "Purchase Order submitted for Master Admin verification."
          : "Purchase Order recorded as received."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit Purchase Order.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAdminVerify(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    const amt = parsedOptionalAmountPaise();
    if (!amt.valid) {
      setError("Enter a valid PO amount in INR.");
      return;
    }
    if (!po && (!poNumber.trim() || !receivedDate)) {
      setError("PO number and received date are required when recording and verifying directly.");
      return;
    }
    setSaving(true);
    try {
      actionKeyRef.current ??= crypto.randomUUID();
      const next = await verifyPurchaseOrder(
        quotation.id,
        {
          version: acceptedVersionNum,
          poNumber: poNumber.trim() || undefined,
          receivedDate: receivedDate || undefined,
          expectedReceiptDate: expectedReceiptDate || undefined,
          poAmountPaise: amt.value,
          customerReference: customerReference.trim() || undefined,
          customerContactPerson: customerContactPerson.trim() || undefined,
          remarks: remarks.trim() || undefined,
          fileIds: attachments.length ? attachments.map((item) => item.fileAssetId) : undefined,
          verificationRemarks: verificationRemarks.trim() || undefined,
        },
        actionKeyRef.current
      );
      actionKeyRef.current = null;
      await syncParentQuotation(next);
      setPanel("none");
      setNotice("Purchase Order verified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify Purchase Order.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestChanges(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (reasonNote.trim().length < 3) {
      setError("Provide meaningful correction remarks (at least 3 characters).");
      return;
    }
    setSaving(true);
    try {
      actionKeyRef.current ??= crypto.randomUUID();
      const next = await requestPoChanges(
        quotation.id,
        {
          version: acceptedVersionNum,
          remarks: reasonNote.trim(),
          expectedReceiptDate: expectedReceiptDate || undefined,
        },
        actionKeyRef.current
      );
      actionKeyRef.current = null;
      await syncParentQuotation(next);
      setPanel("none");
      setNotice("Requested PO corrections from the sales owner.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request PO corrections.");
    } finally {
      setSaving(false);
    }
  }

  async function handleNotRequired(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (reasonNote.trim().length < 3) {
      setError("Explain why a Purchase Order is not required (at least 3 characters).");
      return;
    }
    setSaving(true);
    try {
      actionKeyRef.current ??= crypto.randomUUID();
      const next = await markPoNotRequired(
        quotation.id,
        { version: acceptedVersionNum, reason: reasonNote.trim() },
        actionKeyRef.current
      );
      actionKeyRef.current = null;
      await syncParentQuotation(next);
      setPanel("none");
      setNotice("Marked Purchase Order as Not Required.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update PO status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAdminCorrection(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (reasonNote.trim().length < 3) {
      setError("Correction audit reason is required (at least 3 characters).");
      return;
    }
    const amt = parsedOptionalAmountPaise();
    if (!amt.valid) {
      setError("Enter a valid PO amount in INR.");
      return;
    }
    setSaving(true);
    try {
      actionKeyRef.current ??= crypto.randomUUID();
      const next = await correctPurchaseOrder(
        quotation.id,
        {
          version: acceptedVersionNum,
          status: correctStatus,
          poNumber: poNumber.trim() || undefined,
          receivedDate: receivedDate || undefined,
          expectedReceiptDate: expectedReceiptDate || undefined,
          poAmountPaise: poAmountRupees.trim() ? amt.value : null,
          customerReference: customerReference.trim(),
          customerContactPerson: customerContactPerson.trim(),
          remarks: remarks.trim(),
          fileIds: attachments.map((item) => item.fileAssetId),
          correctionReason: reasonNote.trim(),
        },
        actionKeyRef.current
      );
      actionKeyRef.current = null;
      await syncParentQuotation(next);
      setPanel("none");
      setNotice("Audited PO correction saved with revision history preserved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save PO correction.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePolicyUpdate(nextMode: CommercialPolicyMode) {
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const updated = await saveCommercialPolicy(nextMode);
      setPolicyMode(updated.mode);
      const freshContext = await getQuotationCommercialContext(quotation.id, acceptedVersionNum);
      await syncParentQuotation(freshContext);
      setPanel("none");
      setNotice(`Commercial readiness policy updated: ${policyModeLabel(updated.mode)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update commercial policy.");
    } finally {
      setSaving(false);
    }
  }

  const canEmployeeSubmit =
    !isAdmin &&
    (effectiveStatus === "PENDING" ||
      effectiveStatus === "RECEIVED" ||
      effectiveStatus === "UNDER_VERIFICATION" ||
      effectiveStatus === "CHANGES_REQUIRED");

  return (
    <section
      aria-label="Commercial confirmation and purchase order"
      className="space-y-4 rounded-card border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-base font-extrabold text-fg">
              Commercial Confirmation &amp; Purchase Order
            </h2>
            <span className={`rounded-control px-2.5 py-0.5 text-[11px] font-bold uppercase ${poStatusTone(effectiveStatus)}`}>
              {poStatusLabel(effectiveStatus)}
            </span>
            {advanceSummary && (
              <span className={`rounded-control px-2.5 py-0.5 text-[11px] font-bold uppercase ${advanceStateTone(advanceSummary.advanceState)}`}>
                {advanceStateLabel(advanceSummary.advanceState)}
              </span>
            )}
            {readiness && (
              <span
                className={`rounded-control px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                  readiness.readyForAssignment
                    ? "bg-success-soft text-success"
                    : "bg-warning-soft text-warning"
                }`}
              >
                {readiness.readyForAssignment ? "Work Assignment Ready" : "Readiness Check Pending"}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Accepted {quotation.quotationNumber} v{acceptedVersionNum}. PO verification and advance
            collections remain independent — receiving a PO never creates a payment receipt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEmployeeSubmit && (
            <button
              type="button"
              onClick={() => {
                hydrateFormFromPo();
                setPanel((prev) => (prev === "submit" ? "none" : "submit"));
              }}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-hover"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden />
              {po ? (effectiveStatus === "CHANGES_REQUIRED" ? "Resubmit Corrected PO" : "Update PO Submission") : "Record PO Received"}
            </button>
          )}
          {isAdmin && (
            <>
              {(effectiveStatus === "PENDING" ||
                effectiveStatus === "RECEIVED" ||
                effectiveStatus === "UNDER_VERIFICATION" ||
                effectiveStatus === "CHANGES_REQUIRED") && (
                <button
                  type="button"
                  onClick={() => {
                    hydrateFormFromPo();
                    setPanel((prev) => (prev === "verify" ? "none" : "verify"));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-control bg-success px-3 py-1.5 text-xs font-bold text-accent-fg hover:opacity-90"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  {po ? "Verify PO" : "Record & Verify PO"}
                </button>
              )}
              {po && effectiveStatus !== "NOT_REQUIRED" && (
                <button
                  type="button"
                  onClick={() => {
                    hydrateFormFromPo();
                    setPanel((prev) => (prev === "changes" ? "none" : "changes"));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-control border border-warning/40 bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden /> Request Changes
                </button>
              )}
              {effectiveStatus !== "NOT_REQUIRED" && effectiveStatus !== "VERIFIED" && (
                <button
                  type="button"
                  onClick={() => {
                    hydrateFormFromPo();
                    setPanel((prev) => (prev === "not_required" ? "none" : "not_required"));
                  }}
                  className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
                >
                  Mark PO Not Required
                </button>
              )}
              {po && (
                <button
                  type="button"
                  onClick={() => {
                    hydrateFormFromPo();
                    setPanel((prev) => (prev === "correct" ? "none" : "correct"));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Audited Correction
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanel((prev) => (prev === "policy" ? "none" : "policy"))}
                className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:text-fg"
              >
                Assignment Policy
              </button>
            </>
          )}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading commercial confirmation summary…
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-control border border-success/30 bg-success-soft px-3 py-2 text-xs font-semibold text-success">
          {notice}
        </p>
      )}

      {/* Advance & Balance Summary (sourced from verified PaymentRecord ledger) */}
      {advanceSummary && (
        <div className="grid grid-cols-2 gap-3 rounded-card border border-border bg-surface-2/60 p-3.5 text-xs sm:grid-cols-5">
          <div>
            <p className="label-caps text-[10px]">Accepted Value (v{advanceSummary.acceptedQuotationVersion})</p>
            <p className="mt-1 font-num font-bold text-fg">{formatPaise(advanceSummary.acceptedQuotationAmountPaise)}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Required Advance</p>
            <p className="mt-1 font-num font-bold text-fg">
              {advanceSummary.requiredAdvancePaise != null
                ? formatPaise(advanceSummary.requiredAdvancePaise)
                : "Needs Review"}
            </p>
            <p className="text-[11px] text-muted">{advanceSummary.advanceLabel}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Verified Advance Received</p>
            <p className="mt-1 font-num font-bold text-success">{formatPaise(advanceSummary.verifiedAdvanceReceivedPaise)}</p>
            {advanceSummary.pendingVerificationPaise > 0 && (
              <p className="text-[11px] text-warning">
                +{formatPaise(advanceSummary.pendingVerificationPaise)} awaiting Admin verification
              </p>
            )}
          </div>
          <div>
            <p className="label-caps text-[10px]">Remaining Advance</p>
            <p className="mt-1 font-num font-bold text-fg">
              {advanceSummary.remainingRequiredAdvancePaise != null
                ? formatPaise(advanceSummary.remainingRequiredAdvancePaise)
                : "Review"}
            </p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Total Outstanding</p>
            <p className="mt-1 font-num font-bold text-fg">{formatPaise(advanceSummary.outstandingBalancePaise)}</p>
            {!advanceSummary.hasWorkOrder && (
              <p className="text-[11px] text-muted">Pre-work quotation ledger</p>
            )}
          </div>
        </div>
      )}

      {/* PO Amount Discrepancy Warning */}
      {readiness?.poAmountDiscrepancy?.hasDiscrepancy && (
        <div className="flex items-start gap-2.5 rounded-control border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div>
            <p className="font-bold">Purchase Order Amount Discrepancy</p>
            <p className="mt-0.5">{readiness.poAmountDiscrepancy.message}</p>
          </div>
        </div>
      )}

      {/* Commercial Policy Blocking Summary */}
      {readiness && !readiness.readyForAssignment && readiness.blockingReasons.length > 0 && (
        <div className="rounded-control border border-warning/30 bg-warning-soft/50 px-3.5 py-2.5 text-xs text-fg">
          <p className="font-bold text-warning">
            Work Assignment Readiness ({policyModeLabel(readiness.policyMode)})
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
            {readiness.blockingReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Current PO Record Summary */}
      {po ? (
        <div className="space-y-3 rounded-card border border-border bg-surface-2/40 p-4 text-xs">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="label-caps text-[10px]">PO Record / Number</p>
              <p className="mt-0.5 font-num font-bold text-fg">
                {po.code} {po.poNumber ? `· ${po.poNumber}` : ""}
              </p>
            </div>
            <div>
              <p className="label-caps text-[10px]">Received / Expected</p>
              <p className="mt-0.5 font-medium text-fg">
                {po.receivedDate ? formatQuotationDate(po.receivedDate) : "Pending"}
                {po.expectedReceiptDate ? ` (Expected ${formatQuotationDate(po.expectedReceiptDate)})` : ""}
              </p>
            </div>
            <div>
              <p className="label-caps text-[10px]">PO Amount</p>
              <p className="mt-0.5 font-num font-bold text-fg">
                {po.poAmountPaise != null ? formatPaise(po.poAmountPaise) : "Not specified"}
              </p>
            </div>
            <div>
              <p className="label-caps text-[10px]">Customer Reference</p>
              <p className="mt-0.5 font-medium text-fg">
                {po.customerReference || po.customerContactPerson || "—"}
                {po.customerReference && po.customerContactPerson ? ` (${po.customerContactPerson})` : ""}
              </p>
            </div>
          </div>

          {po.remarks && (
            <p className="text-muted">
              <strong className="text-fg">Remarks:</strong> {po.remarks}
            </p>
          )}
          {po.status === "VERIFIED" && po.verifiedAt && (
            <p className="flex items-center gap-1.5 text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Verified by {po.verifiedByName || "Master Admin"} on {formatDateTime(po.verifiedAt)}
              {po.verificationRemarks ? ` — ${po.verificationRemarks}` : ""}
            </p>
          )}
          {po.status === "CHANGES_REQUIRED" && po.verificationRemarks && (
            <p className="rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-danger">
              <strong>Corrections requested:</strong> {po.verificationRemarks}
            </p>
          )}
          {po.status === "NOT_REQUIRED" && po.notRequiredReason && (
            <p className="text-muted">
              <strong className="text-fg">PO Not Required Decision:</strong> {po.notRequiredReason}
              {po.notRequiredByName ? ` (${po.notRequiredByName})` : ""}
            </p>
          )}

          {po.attachmentSnapshots.length > 0 && (
            <div className="space-y-1.5 border-t border-border/60 pt-2.5">
              <p className="label-caps flex items-center gap-1 text-[10px]">
                <Paperclip className="h-3 w-3" aria-hidden /> Private PO Supporting Documents ({po.attachmentSnapshots.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {po.attachmentSnapshots.map((att) => (
                  <button
                    key={att.fileAssetId}
                    type="button"
                    disabled={downloadingFileId === att.fileAssetId}
                    onClick={() => void handleDownloadFile(att)}
                    className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg hover:bg-surface-2 disabled:opacity-50"
                  >
                    {downloadingFileId === att.fileAssetId ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                    ) : (
                      <ArrowDownToLine className="h-3 w-3 text-accent" aria-hidden />
                    )}
                    <FileText className="h-3 w-3 text-muted" aria-hidden />
                    <span className="max-w-[180px] truncate">{att.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-control border border-border/70 bg-surface-2/40 px-3.5 py-2.5 text-xs text-muted">
          No Purchase Order submitted yet for {quotation.quotationNumber} v{acceptedVersionNum}. Historical
          accepted quotations continue working without a PO unless Master Admin enables a strict assignment policy.
        </p>
      )}

      {/* Employee PO Submission / Resubmit Form */}
      {(panel === "submit" || panel === "verify" || panel === "correct") && (
        <form
          onSubmit={
            panel === "submit"
              ? handleEmployeeSubmit
              : panel === "verify"
                ? handleAdminVerify
                : handleAdminCorrection
          }
          className="space-y-3 rounded-card border border-accent/30 bg-surface-2/50 p-4"
        >
          <p className="text-xs font-extrabold uppercase tracking-wider text-fg">
            {panel === "submit"
              ? "Record / Submit Purchase Order"
              : panel === "verify"
                ? po
                  ? "Verify Submitted Purchase Order"
                  : "Record & Verify Purchase Order"
                : "Audited PO Correction (Master Admin)"}
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-muted">
              PO Number {panel === "submit" || !po ? "*" : ""}
              <input
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="e.g. PO-ACME-2026-041"
                maxLength={120}
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Received Date {panel === "submit" || !po ? "*" : ""}
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              PO Amount (INR, optional)
              <input
                value={poAmountRupees}
                onChange={(e) => setPoAmountRupees(e.target.value)}
                placeholder="e.g. 50000.00"
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Customer Reference
              <input
                value={customerReference}
                onChange={(e) => setCustomerReference(e.target.value)}
                placeholder="Vendor portal / email thread ref"
                maxLength={300}
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Customer Contact Person
              <input
                value={customerContactPerson}
                onChange={(e) => setCustomerContactPerson(e.target.value)}
                placeholder="Procurement contact name"
                maxLength={160}
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Expected Receipt Date
              <input
                type="date"
                value={expectedReceiptDate}
                onChange={(e) => setExpectedReceiptDate(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          {panel === "submit" && (
            <label className="block text-xs font-semibold text-muted sm:max-w-xs">
              Submission Status
              <select
                value={submitAs}
                onChange={(e) => setSubmitAs(e.target.value as "UNDER_VERIFICATION" | "RECEIVED")}
                className={inputClass}
              >
                <option value="UNDER_VERIFICATION">Submit for Master Admin Verification</option>
                <option value="RECEIVED">Save as PO Received (Draft Submission)</option>
              </select>
            </label>
          )}

          {panel === "correct" && (
            <label className="block text-xs font-semibold text-muted sm:max-w-xs">
              Resulting PO Status
              <select
                value={correctStatus}
                onChange={(e) => setCorrectStatus(e.target.value as PurchaseOrderStatus)}
                className={inputClass}
              >
                <option value="VERIFIED">PO Verified</option>
                <option value="UNDER_VERIFICATION">Under Verification</option>
                <option value="RECEIVED">PO Received</option>
                <option value="CHANGES_REQUIRED">Changes Required</option>
                <option value="NOT_REQUIRED">PO Not Required</option>
                <option value="PENDING">PO Pending</option>
              </select>
            </label>
          )}

          <label className="block text-xs font-semibold text-muted">
            Commercial Remarks
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              maxLength={3000}
              placeholder="Billing instructions, validity or scope alignment notes..."
              className={inputClass}
            />
          </label>

          {panel === "verify" && (
            <label className="block text-xs font-semibold text-muted">
              Admin Verification Notes
              <input
                value={verificationRemarks}
                onChange={(e) => setVerificationRemarks(e.target.value)}
                maxLength={2000}
                placeholder="Verified PO stamp, terms and quotation alignment"
                className={inputClass}
              />
            </label>
          )}

          {panel === "correct" && (
            <label className="block text-xs font-semibold text-muted">
              Mandatory Audit Reason for Correction *
              <input
                required
                minLength={3}
                maxLength={1000}
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="Explain why the verified PO details are being corrected"
                className={inputClass}
              />
            </label>
          )}

          <div className="space-y-2 rounded-control border border-border bg-surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg">
                Private PO Attachments (PDF, PNG, JPG, WEBP)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-fg hover:bg-surface">
                {uploadingFiles ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Paperclip className="h-3.5 w-3.5" aria-hidden />}
                {uploadingFiles ? "Uploading…" : "Upload Private PO Files"}
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  multiple
                  disabled={uploadingFiles}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            {attachments.length > 0 && (
              <ul className="space-y-1 text-xs">
                {attachments.map((att) => (
                  <li key={att.fileAssetId} className="flex items-center justify-between gap-2 rounded-control bg-surface-2/60 px-2.5 py-1">
                    <span className="truncate font-medium text-fg">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => removePendingAttachment(att.fileAssetId)}
                      className="text-[11px] font-bold text-danger hover:underline"
                    >
                      Detach
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanel("none")}
              className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingFiles}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {panel === "submit"
                ? "Save PO Submission"
                : panel === "verify"
                  ? "Confirm Verified PO"
                  : "Save Audited Correction"}
            </button>
          </div>
        </form>
      )}

      {/* Master Admin Request Corrections / Not Required Forms */}
      {(panel === "changes" || panel === "not_required") && isAdmin && (
        <form
          onSubmit={panel === "changes" ? handleRequestChanges : handleNotRequired}
          className="space-y-3 rounded-card border border-warning/30 bg-surface-2/50 p-4"
        >
          <p className="text-xs font-extrabold uppercase tracking-wider text-fg">
            {panel === "changes" ? "Request Purchase Order Corrections" : "Mark Purchase Order Not Required"}
          </p>
          <label className="block text-xs font-semibold text-muted">
            {panel === "changes" ? "Correction Remarks *" : "Authorization Reason *"}
            <textarea
              required
              minLength={3}
              rows={2}
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              placeholder={
                panel === "changes"
                  ? "Specify missing stamp, mismatched PO number or unclear document scan..."
                  : "e.g. Direct cash/advance retail client under signed quotation acceptance"
              }
              className={inputClass}
            />
          </label>
          {panel === "changes" && (
            <label className="block text-xs font-semibold text-muted sm:max-w-xs">
              Updated Expected Receipt Date (optional)
              <input
                type="date"
                value={expectedReceiptDate}
                onChange={(e) => setExpectedReceiptDate(e.target.value)}
                className={inputClass}
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanel("none")}
              className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-control bg-warning px-4 py-1.5 text-xs font-bold text-accent-fg disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {panel === "changes" ? "Send Correction Request" : "Confirm PO Not Required"}
            </button>
          </div>
        </form>
      )}

      {/* Master Admin Commercial Readiness Policy Selector */}
      {panel === "policy" && isAdmin && (
        <div className="space-y-3 rounded-card border border-border bg-surface-2/60 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-fg">
            Work Assignment Commercial Readiness Policy
          </p>
          <p className="text-xs text-muted">
            Controls whether Work Order conversion requires a Verified PO and/or Verified Advance. Master Admin can always override individual conversions with an audited reason.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                "NEITHER_REQUIRED",
                "REQUIRE_VERIFIED_PO",
                "REQUIRE_VERIFIED_ADVANCE",
                "REQUIRE_BOTH",
              ] as CommercialPolicyMode[]
            ).map((modeOption) => (
              <button
                key={modeOption}
                type="button"
                disabled={saving}
                onClick={() => void handlePolicyUpdate(modeOption)}
                className={`rounded-control border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  policyMode === modeOption
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border bg-surface text-fg hover:bg-surface-2"
                }`}
              >
                {policyModeLabel(modeOption)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PO Revision & Audit History */}
      {po && (po.revisionHistory.length > 0 || po.history.length > 0) && (
        <details className="rounded-control border border-border/70 bg-surface-2/30 p-3 text-xs">
          <summary className="flex cursor-pointer items-center gap-1.5 font-bold text-fg">
            <History className="h-3.5 w-3.5 text-accent" aria-hidden />
            Purchase Order Audit &amp; Revision History ({po.revisionHistory.length} snapshots · {po.history.length} events)
          </summary>
          <div className="mt-3 space-y-3">
            {po.revisionHistory.length > 0 && (
              <div className="space-y-1.5">
                <p className="label-caps text-[10px]">Prior Submission / Verification Snapshots</p>
                {po.revisionHistory.map((rev) => (
                  <div key={rev.id} className="rounded-control border border-border bg-surface px-3 py-2">
                    <p className="font-bold text-fg">
                      Snapshot #{rev.revisionNumber} · {poStatusLabel(rev.status)}
                      {rev.poNumber ? ` (${rev.poNumber})` : ""}
                      {rev.poAmountPaise != null ? ` · ${formatPaise(rev.poAmountPaise)}` : ""}
                    </p>
                    <p className="mt-0.5 text-muted">
                      {rev.reason || rev.verificationRemarks || "Archived state"}
                      {rev.capturedAt ? ` · ${formatDateTime(rev.capturedAt)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
            {po.history.length > 0 && (
              <ul className="space-y-1">
                {po.history.slice().reverse().map((item) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-border/50 pb-1 last:border-0">
                    <span className="text-fg">
                      <strong>{item.action.replaceAll("_", " ")}</strong>
                      {item.actorName ? ` · ${item.actorName}` : ""}
                      {item.note ? ` — ${item.note}` : ""}
                    </span>
                    <span className="text-muted">{formatDateTime(item.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
    </section>
  );
}
