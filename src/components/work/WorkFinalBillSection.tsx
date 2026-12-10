"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Mail,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  addBillCreditNote,
  approveFinalBill,
  getFinalBillPdfBlob,
  getWorkFinalBill,
  issueFinalBill,
  requestFinalBillChanges,
  sendFinalBillEmail,
  submitFinalBill,
  updateAgencyBillingSettings,
  upsertFinalBill,
  type WorkFinalBillResponse,
} from "@/lib/api/bills";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type { BillLineItem, BillTaxMode } from "@/lib/types";

function inr(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function WorkFinalBillSection({
  workId,
  portal,
}: {
  workId: string;
  portal: "admin" | "employee";
}) {
  const [data, setData] = useState<WorkFinalBillResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [taxMode, setTaxMode] = useState<BillTaxMode>("CGST_SGST");
  const [servicePeriod, setServicePeriod] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [lineItems, setLineItems] = useState<BillLineItem[]>([]);

  // Admin review / issue / credit note
  const [changeNote, setChangeNote] = useState("");
  const [changePromptOpen, setChangePromptOpen] = useState(false);
  const [authorizeSend, setAuthorizeSend] = useState(true);
  const [cnOpen, setCnOpen] = useState(false);
  const [cnAmountRupees, setCnAmountRupees] = useState("");
  const [cnReason, setCnReason] = useState("");

  // Admin billing settings config
  const [taxConfigOpen, setTaxConfigOpen] = useState(false);
  const [legalName, setLegalName] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [billingPhone, setBillingPhone] = useState("");

  // Email bill modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");

  const submitKeyRef = useRef<string>("");
  const issueKeyRef = useRef<string>("");
  const emailKeyRef = useRef<string>("");

  const loadBill = useCallback(async () => {
    try {
      const res = await getWorkFinalBill(workId);
      setData(res);
      const source = res.bill || res.suggestedDraft;
      if (source) {
        setTaxMode(source.taxMode);
        setServicePeriod(source.servicePeriod || "");
        setCustomerAddress(source.customerDetails?.billingAddress || "");
        setCustomerGstin(source.customerDetails?.gstin || "");
        setPaymentTerms(source.paymentTerms || "");
        setLineItems(source.lineItems || []);
        setLegalName(source.agencyDetails?.legalName || "");
        setRegAddress(source.agencyDetails?.registeredAddress || "");
        setGstin(source.agencyDetails?.gstin || "");
        setStateCode(source.agencyDetails?.stateCode || "");
        setBillingEmail(source.agencyDetails?.billingEmail || "");
        setBillingPhone(source.agencyDetails?.billingPhone || "");
        setEmailTo(source.customerDetails?.email || "");
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Final Bill workspace.");
    } finally {
      setLoading(false);
    }
  }, [workId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBill();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBill]);

  useLiveSync(["bills", "invoices", "payments", "works", "settings"], () => {
    void loadBill();
  }, { enabled: !editorOpen && !taxConfigOpen });

  const bill = data?.bill || null;
  const isAdmin = portal === "admin" || data?.accessLevel === "ADMIN";
  const canMutate = isAdmin || data?.accessLevel === "EXECUTION";
  const isEditable = !bill || ["DRAFT", "CHANGES_REQUESTED"].includes(bill.status);
  const canExportPdf = Boolean(bill && ["APPROVED", "ISSUED", "SENT"].includes(bill.status));
  const canSendEmail = Boolean(
    bill &&
      ["APPROVED", "ISSUED", "SENT"].includes(bill.status) &&
      (isAdmin || (data?.accessLevel === "EXECUTION" && bill.adminAuthorizeSend))
  );

  async function handleSaveDraft(e: FormEvent) {
    e.preventDefault();
    if (lineItems.length === 0) {
      setError("Add at least one billing line item.");
      return;
    }
    setBusy("save-draft");
    setError("");
    setNotice("");
    try {
      await upsertFinalBill({
        workId,
        taxMode,
        servicePeriod: servicePeriod.trim(),
        paymentTerms: paymentTerms.trim(),
        customerBillingAddress: customerAddress.trim(),
        customerGstin: customerGstin.trim(),
        lineItems: lineItems.map((i) => ({
          serviceId: i.serviceId,
          serviceName: i.serviceName,
          description: i.description || "",
          quantityMilli: Number(i.quantityMilli || 1000),
          unit: i.unit || "Unit",
          unitRatePaise: Number(i.unitRatePaise || 0),
          discountBps: Number(i.discountBps || 0),
          taxRateBps: Number(i.taxRateBps || 0),
        })),
      });
      setEditorOpen(false);
      setNotice("Final bill draft saved and recalculated on server.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save final bill.");
    } finally {
      setBusy("");
    }
  }

  async function handleSubmitBill() {
    if (!bill) return;
    if (!submitKeyRef.current) submitKeyRef.current = crypto.randomUUID();
    setBusy("submit-bill");
    setError("");
    setNotice("");
    try {
      await submitFinalBill(bill.id, submitKeyRef.current);
      submitKeyRef.current = "";
      setNotice("Final bill submitted for Master Admin approval.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit bill.");
    } finally {
      setBusy("");
    }
  }

  async function handleApproveBill() {
    if (!bill) return;
    setBusy("approve-bill");
    setError("");
    try {
      await approveFinalBill(bill.id);
      setNotice("Final bill approved.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve bill.");
    } finally {
      setBusy("");
    }
  }

  async function handleRequestChanges(e: FormEvent) {
    e.preventDefault();
    if (!bill || !changeNote.trim()) return;
    setBusy("changes-bill");
    setError("");
    try {
      await requestFinalBillChanges(bill.id, changeNote.trim());
      setChangePromptOpen(false);
      setChangeNote("");
      setNotice("Bill returned for changes.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to request changes.");
    } finally {
      setBusy("");
    }
  }

  async function handleIssueBill() {
    if (!bill) return;
    if (!issueKeyRef.current) issueKeyRef.current = crypto.randomUUID();
    setBusy("issue-bill");
    setError("");
    try {
      const issued = await issueFinalBill(bill.id, {
        authorizeEmployeeSend: authorizeSend,
        idempotencyKey: issueKeyRef.current,
      });
      issueKeyRef.current = "";
      setNotice(`Official invoice ${issued.invoiceNumber} issued.`);
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue invoice.");
    } finally {
      setBusy("");
    }
  }

  async function handleCreditNote(e: FormEvent) {
    e.preventDefault();
    if (!bill) return;
    const rupees = Number(cnAmountRupees);
    if (Number.isNaN(rupees) || rupees <= 0 || !cnReason.trim()) {
      setError("Enter a valid credit note INR amount and reason.");
      return;
    }
    setBusy("credit-note");
    setError("");
    try {
      await addBillCreditNote(bill.id, {
        amountPaise: Math.round(rupees * 100),
        reason: cnReason.trim(),
        idempotencyKey: crypto.randomUUID(),
      });
      setCnOpen(false);
      setCnAmountRupees("");
      setCnReason("");
      setNotice("Credit note issued.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add credit note.");
    } finally {
      setBusy("");
    }
  }

  async function handleSaveTaxConfig(e: FormEvent) {
    e.preventDefault();
    setBusy("save-tax");
    setError("");
    try {
      await updateAgencyBillingSettings({
        legalName: legalName.trim(),
        registeredAddress: regAddress.trim(),
        gstin: gstin.trim().toUpperCase(),
        stateCode: stateCode.trim(),
        billingEmail: billingEmail.trim(),
        billingPhone: billingPhone.trim(),
      });
      setTaxConfigOpen(false);
      setNotice("Agency legal & GSTIN settings updated.");
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save agency billing settings.");
    } finally {
      setBusy("");
    }
  }

  async function handleDownloadPdf() {
    if (!bill) return;
    setBusy("pdf");
    setError("");
    try {
      const blob = await getFinalBillPdfBlob(bill.id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download bill PDF.");
    } finally {
      setBusy("");
    }
  }

  async function handleSendEmail(e: FormEvent) {
    e.preventDefault();
    if (!bill || !emailTo.trim()) return;
    if (!emailKeyRef.current) emailKeyRef.current = crypto.randomUUID();
    setBusy("send-email");
    setError("");
    setNotice("");
    try {
      await sendFinalBillEmail(bill.id, {
        recipientEmail: emailTo.trim(),
        subject: emailSubject.trim() || undefined,
        message: emailMessage.trim() || undefined,
        idempotencyKey: emailKeyRef.current,
      });
      emailKeyRef.current = "";
      setEmailModalOpen(false);
      setNotice(`Approved bill emailed to ${emailTo.trim()} via SMTP.`);
      await loadBill();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send bill email.");
    } finally {
      setBusy("");
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-card border border-border bg-surface p-6 text-xs text-muted flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading Final Billing &amp; Invoice details…
      </div>
    );
  }

  return (
    <section className="rounded-card border border-border bg-surface p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-fg">
            <FileCheck2 className="h-4 w-4 text-accent" /> Final Billing &amp; Official Invoice
          </h2>
          <p className="text-xs text-muted">
            Prepare bill drafts from accepted quotation pricing, submit for Master Admin approval, issue official invoices, and email PDFs via SMTP.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTaxConfigOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg"
            >
              <Settings2 className="h-3.5 w-3.5" /> Agency Tax Config
            </button>
          )}
          {canMutate && isEditable && (
            <button
              type="button"
              onClick={() => setEditorOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-hover"
            >
              {bill ? "Edit Draft Bill" : "Prepare Draft Final Bill"}
            </button>
          )}
          {canExportPdf && (
            <button
              type="button"
              disabled={busy === "pdf"}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" /> Download Approved PDF
            </button>
          )}
          {canSendEmail && (
            <button
              type="button"
              onClick={() => {
                const inv = bill?.invoiceNumber || bill?.code || "";
                setEmailSubject(`Invoice ${inv} — ${bill?.workCode || "MAAAD Agency"}`);
                setEmailMessage(
                  `Dear ${bill?.customerDetails?.name || "Client"},\n\nPlease find attached official invoice ${inv} for your work order ${bill?.workCode || ""}.`
                );
                setEmailModalOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-control bg-fg px-3 py-1.5 text-xs font-bold text-bg hover:opacity-90"
            >
              <Mail className="h-3.5 w-3.5" /> Send Approved Bill via Email
            </button>
          )}
        </div>
      </div>

      {data && data.missingTaxFields.length > 0 && (
        <div className="flex items-start gap-2 rounded-control border border-warning/30 bg-warning-soft p-3 text-xs text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">Agency Tax / Legal Configuration Incomplete</p>
            <p className="mt-0.5">
              Missing: {data.missingTaxFields.join(", ")}. Official Tax Invoices with GST cannot be issued until configured by Master Admin.
            </p>
          </div>
        </div>
      )}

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

      {/* Admin Tax Config Form */}
      {isAdmin && taxConfigOpen && (
        <form onSubmit={handleSaveTaxConfig} className="space-y-3 rounded-control border border-border bg-surface-2/60 p-4">
          <p className="text-xs font-bold uppercase text-fg">Configure Agency Legal &amp; GSTIN Details</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input type="text" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Legal Business Name" className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN (e.g. 23AAAAA0000A1Z5)" className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            <input type="text" value={regAddress} onChange={(e) => setRegAddress(e.target.value)} placeholder="Registered Billing Address" className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg sm:col-span-2" />
            <input type="text" value={stateCode} onChange={(e) => setStateCode(e.target.value)} placeholder="State Code (e.g. 23)" className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            <input type="email" value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} placeholder="Billing Contact Email" className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy === "save-tax"} className="rounded-control bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-fg">
              Save Agency Billing Info
            </button>
            <button type="button" onClick={() => setTaxConfigOpen(false)} className="rounded-control border border-border px-3 py-1.5 text-xs font-bold text-fg">
              Close
            </button>
          </div>
        </form>
      )}

      {/* Email Final Bill Modal */}
      {canSendEmail && emailModalOpen && (
        <form onSubmit={handleSendEmail} className="space-y-3 rounded-control border border-border bg-surface-2/60 p-4">
          <p className="text-xs font-bold uppercase text-fg">Send Approved Final Bill via SMTP</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted">
              Recipient Email *
              <input type="email" required value={emailTo} onChange={(e) => setEmailTo(e.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            </label>
            <label className="text-xs font-semibold text-muted">
              Subject *
              <input type="text" required value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            </label>
          </div>
          <textarea rows={3} value={emailMessage} onChange={(e) => setEmailMessage(e.target.value)} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy === "send-email"} className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">
              {busy === "send-email" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              Dispatch Bill Email (PDF Attached)
            </button>
            <button type="button" onClick={() => setEmailModalOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Bill Status Summary */}
      {bill && (
        <div className="space-y-4 rounded-control border border-border bg-surface-2/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-fg">
                  {bill.invoiceNumber || bill.code}
                </span>
                <span className="rounded-full bg-surface px-2.5 py-0.5 text-[10px] font-bold border border-border text-fg">
                  {bill.status.replaceAll("_", " ")}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                    bill.paymentStatusLabel === "FULLY_PAID"
                      ? "bg-success-soft text-success"
                      : bill.paymentStatusLabel === "PARTIALLY_PAID"
                        ? "bg-warning-soft text-warning"
                        : "bg-surface px-2 border border-border text-muted"
                  )}
                >
                  {bill.paymentStatusLabel.replaceAll("_", " ")}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Grand Total <strong className="text-fg">{inr(bill.totals.grandTotalPaise)}</strong> · Verified Paid <strong className="text-success">{inr(bill.verifiedPaidPaise)}</strong> · Balance <strong className="text-accent">{inr(bill.outstandingBalancePaise)}</strong>
                {bill.taxMode !== "NONE" && bill.totals.taxPaise > 0
                  ? bill.taxMode === "CGST_SGST"
                    ? ` (CGST ${inr(bill.totals.cgstPaise)} + SGST ${inr(bill.totals.sgstPaise)})`
                    : ` (IGST ${inr(bill.totals.igstPaise)})`
                  : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canMutate && ["DRAFT", "CHANGES_REQUESTED"].includes(bill.status) && (
                <button
                  type="button"
                  disabled={busy === "submit-bill"}
                  onClick={() => void handleSubmitBill()}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg"
                >
                  <Send className="h-3.5 w-3.5" /> Submit for Admin Approval
                </button>
              )}
              {isAdmin && ["DRAFT", "PENDING_APPROVAL"].includes(bill.status) && (
                <>
                  <button
                    type="button"
                    disabled={busy === "approve-bill"}
                    onClick={() => void handleApproveBill()}
                    className="inline-flex items-center gap-1 rounded-control bg-success-soft px-3 py-1.5 text-xs font-bold text-success"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  {bill.status === "PENDING_APPROVAL" && (
                    <button
                      type="button"
                      onClick={() => setChangePromptOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-control bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Request Changes
                    </button>
                  )}
                </>
              )}
              {isAdmin && bill.status === "APPROVED" && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-fg">
                    <input
                      type="checkbox"
                      checked={authorizeSend}
                      onChange={(e) => setAuthorizeSend(e.target.checked)}
                      className="h-3.5 w-3.5 accent-accent"
                    />
                    Allow Employee Send
                  </label>
                  <button
                    type="button"
                    disabled={busy === "issue-bill"}
                    onClick={() => void handleIssueBill()}
                    className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-fg"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Issue Official Invoice
                  </button>
                </div>
              )}
              {isAdmin && ["ISSUED", "SENT"].includes(bill.status) && (
                <button
                  type="button"
                  onClick={() => setCnOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-fg"
                >
                  + Credit Note
                </button>
              )}
            </div>
          </div>

          {bill.changeRequestNote && (
            <p className="rounded border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
              <strong>Admin Review Note:</strong> {bill.changeRequestNote}
            </p>
          )}

          {isAdmin && changePromptOpen && (
            <form onSubmit={handleRequestChanges} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Describe billing changes needed..."
                className="flex-1 rounded-control border border-border bg-surface px-3 py-1.5 text-xs text-fg"
              />
              <button type="submit" disabled={busy === "changes-bill"} className="rounded-control bg-warning px-3 py-1.5 text-xs font-bold text-white">
                Send Feedback
              </button>
            </form>
          )}

          {isAdmin && cnOpen && (
            <form onSubmit={handleCreditNote} className="grid gap-2 rounded border border-border bg-surface p-3 sm:grid-cols-3">
              <input type="number" required min="1" step="0.01" value={cnAmountRupees} onChange={(e) => setCnAmountRupees(e.target.value)} placeholder="Credit amount (INR)" className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg" />
              <input type="text" required value={cnReason} onChange={(e) => setCnReason(e.target.value)} placeholder="Credit note reason" className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg" />
              <button type="submit" disabled={busy === "credit-note"} className="rounded bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg">
                Issue Credit Note
              </button>
            </form>
          )}

          {bill.creditNotes?.length > 0 && (
            <div className="space-y-1 border-t border-border/70 pt-2 text-xs">
              <p className="font-bold text-muted">Issued Credit Notes:</p>
              {bill.creditNotes.map((cnNote) => (
                <p key={cnNote.id} className="text-fg">
                  <strong>{cnNote.noteNumber}</strong> — {inr(cnNote.amountPaise)} ({cnNote.reason}) · {formatDate(cnNote.issuedAt)}
                </p>
              ))}
            </div>
          )}

          {bill.history?.length > 0 && (
            <div className="border-t border-border/70 pt-2 text-[11px] text-muted">
              Latest event: {bill.history[bill.history.length - 1].action.replaceAll("_", " ")} by{" "}
              {bill.history[bill.history.length - 1].actorName} on{" "}
              {formatDateTime(bill.history[bill.history.length - 1].timestamp)}
            </div>
          )}
        </div>
      )}

      {/* Bill Draft Builder */}
      {canMutate && isEditable && editorOpen && (
        <form onSubmit={handleSaveDraft} className="space-y-4 rounded-control border border-border bg-surface-2/40 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-muted">
              Tax Mode
              <select
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value as BillTaxMode)}
                className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              >
                <option value="CGST_SGST">CGST + SGST (Intra-State)</option>
                <option value="IGST">IGST (Inter-State)</option>
                <option value="NONE">No GST Breakdown</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Service Period (optional)
              <input type="text" value={servicePeriod} onChange={(e) => setServicePeriod(e.target.value)} placeholder="e.g. Nov – Dec 2026" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            </label>
            <label className="text-xs font-semibold text-muted">
              Customer GSTIN (optional)
              <input type="text" value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value)} placeholder="23XXXXX..." className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
            </label>
          </div>
          <label className="block text-xs font-semibold text-muted">
            Customer Billing Address
            <input type="text" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder="Customer street, city, state, PIN" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-muted">Service Line Items (Server Calculates Exact Totals)</p>
              <button
                type="button"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    { serviceName: "", description: "", quantityMilli: 1000, unit: "Unit", unitRatePaise: 0, discountBps: 0, taxRateBps: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-accent"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>
            {lineItems.map((item, idx) => (
              <div key={idx} className="grid gap-2 rounded border border-border bg-surface p-2.5 sm:grid-cols-6">
                <input
                  type="text"
                  required
                  value={item.serviceName}
                  onChange={(e) => setLineItems((prev) => prev.map((r, i) => (i === idx ? { ...r, serviceName: e.target.value } : r)))}
                  placeholder="Service item *"
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg sm:col-span-2"
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={Math.round((item.quantityMilli || 1000) / 1000)}
                  onChange={(e) => setLineItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantityMilli: Math.max(1, Number(e.target.value)) * 1000 } : r)))}
                  placeholder="Qty"
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unitRatePaise / 100}
                  onChange={(e) => setLineItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unitRatePaise: Math.round(Number(e.target.value || 0) * 100) } : r)))}
                  placeholder="Rate INR"
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg"
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={(item.taxRateBps || 0) / 100}
                  onChange={(e) => setLineItems((prev) => prev.map((r, i) => (i === idx ? { ...r, taxRateBps: Math.round(Number(e.target.value || 0) * 100) } : r)))}
                  placeholder="Tax %"
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-fg"
                />
                <div className="flex items-center justify-end">
                  {lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-danger hover:opacity-75"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <label className="block text-xs font-semibold text-muted">
            Payment Terms
            <textarea rows={2} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
          </label>

          <div className="flex gap-2">
            <button type="submit" disabled={busy === "save-draft"} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">
              {busy === "save-draft" ? "Saving…" : "Save Final Bill Draft"}
            </button>
            <button type="button" onClick={() => setEditorOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
