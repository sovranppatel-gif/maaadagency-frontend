"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  IndianRupee,
  Loader2,
  Mail,
  Plus,
  ReceiptText,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  createPaymentPromise,
  createPaymentRecord,
  getWorkPaymentLedger,
  recordPaymentTransaction,
  requestPaymentReminder,
  updatePaymentMilestone,
  updatePaymentPromise,
  verifyPaymentTransaction,
} from "@/lib/api/payments";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type {
  PaymentMethod,
  PaymentPromiseItem,
  PaymentRecordItem,
  PromiseStatus,
  WorkPaymentLedger,
} from "@/lib/types";

function inr(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function WorkPaymentSection({
  workId,
  portal,
  onLedgerChange,
}: {
  workId: string;
  portal: "admin" | "employee";
  onLedgerChange?: (ledger: WorkPaymentLedger) => void;
}) {
  const [ledger, setLedger] = useState<WorkPaymentLedger | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Add Milestone (Admin)
  const [addMilestoneOpen, setAddMilestoneOpen] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msAmountRupees, setMsAmountRupees] = useState("");
  const [msDueDate, setMsDueDate] = useState("");
  const [msNotes, setMsNotes] = useState("");

  // Edit Milestone (Admin)
  const [editingMilestone, setEditingMilestone] = useState<PaymentRecordItem | null>(null);
  const [editMsTitle, setEditMsTitle] = useState("");
  const [editMsAmountRupees, setEditMsAmountRupees] = useState("");
  const [editMsDueDate, setEditMsDueDate] = useState("");
  const [editMsNotes, setEditMsNotes] = useState("");

  // Record Customer Payment Submission (Employee or Admin)
  const [payOpen, setPayOpen] = useState(false);
  const [payMilestoneId, setPayMilestoneId] = useState("");
  const [payAmountRupees, setPayAmountRupees] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("UPI");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payProofName, setPayProofName] = useState("");
  const [payProofRef, setPayProofRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payPromiseId, setPayPromiseId] = useState("");
  const [payVerifyNow, setPayVerifyNow] = useState(portal === "admin");
  const payKeyRef = useRef<string>("");

  // Record Payment Promise
  const [promiseOpen, setPromiseOpen] = useState(false);
  const [promAmountRupees, setPromAmountRupees] = useState("");
  const [promDate, setPromDate] = useState("");
  const [promStatement, setPromStatement] = useState("");
  const [promFollowUp, setPromFollowUp] = useState("");
  const [promRemarks, setPromRemarks] = useState("");
  const promiseKeyRef = useRef<string>("");

  // Admin Verify Rejection Note
  const [rejectTx, setRejectTx] = useState<{ paymentId: string; txId: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadLedger = useCallback(async () => {
    try {
      const data = await getWorkPaymentLedger(workId);
      setLedger(data);
      onLedgerChange?.(data);
      if (data.milestones.length > 0) {
        setPayMilestoneId((prev) => prev || data.milestones[0].id);
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payment ledger.");
    } finally {
      setLoading(false);
    }
  }, [workId, onLedgerChange]);

  useEffect(() => {
    if (portal !== "admin") return;
    const timer = window.setTimeout(() => {
      void loadLedger();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLedger, portal]);

  useLiveSync(["payments", "bills", "receipts", "works"], () => {
    void loadLedger();
  }, { enabled: portal === "admin" });

  const isAdmin = portal === "admin" || ledger?.accessLevel === "ADMIN";
  const canReportPayments = isAdmin || ledger?.accessLevel === "SALES_READONLY";

  if (portal === "employee") return null;

  async function handleCreateMilestone(e: FormEvent) {
    e.preventDefault();
    const rupees = Number(msAmountRupees);
    if (!msTitle.trim() || Number.isNaN(rupees) || rupees <= 0) {
      setError("Enter a valid milestone title and INR amount.");
      return;
    }
    setBusy("add-ms");
    setError("");
    setNotice("");
    try {
      await createPaymentRecord({
        workId,
        paymentMilestone: msTitle.trim(),
        amountDuePaise: Math.round(rupees * 100),
        dueDate: msDueDate || undefined,
        notes: msNotes.trim(),
      });
      setAddMilestoneOpen(false);
      setMsTitle("");
      setMsAmountRupees("");
      setMsDueDate("");
      setMsNotes("");
      setNotice("Payment milestone created.");
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create milestone.");
    } finally {
      setBusy("");
    }
  }

  async function handleSaveMilestoneEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingMilestone) return;
    const rupees = Number(editMsAmountRupees);
    if (!editMsTitle.trim() || Number.isNaN(rupees) || rupees <= 0) {
      setError("Enter valid milestone details.");
      return;
    }
    setBusy("edit-ms");
    setError("");
    try {
      await updatePaymentMilestone(editingMilestone.id, {
        paymentMilestone: editMsTitle.trim(),
        amountDuePaise: editingMilestone.status === "PAID" ? undefined : Math.round(rupees * 100),
        dueDate: editMsDueDate || undefined,
        notes: editMsNotes.trim(),
      });
      setEditingMilestone(null);
      setNotice("Payment milestone updated.");
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update milestone.");
    } finally {
      setBusy("");
    }
  }

  async function handleSubmitPaymentTx(e: FormEvent) {
    e.preventDefault();
    const rupees = Number(payAmountRupees);
    if (!payMilestoneId || Number.isNaN(rupees) || rupees <= 0) {
      setError("Select a milestone and enter a valid positive INR amount.");
      return;
    }
    if (!payKeyRef.current) payKeyRef.current = crypto.randomUUID();
    setBusy("submit-pay");
    setError("");
    setNotice("");
    try {
      await recordPaymentTransaction(payMilestoneId, {
        amountPaise: Math.round(rupees * 100),
        paymentDate: payDate || undefined,
        paymentMethod: payMethod,
        referenceId: payRef.trim(),
        proofName: payProofName.trim(),
        proofReference: payProofRef.trim(),
        notes: payNotes.trim(),
        linkedPromiseId: payPromiseId || undefined,
        verifyNow: isAdmin ? payVerifyNow : false,
        idempotencyKey: payKeyRef.current,
      });
      payKeyRef.current = "";
      setPayOpen(false);
      setPayAmountRupees("");
      setPayRef("");
      setPayProofName("");
      setPayProofRef("");
      setPayNotes("");
      setPayPromiseId("");
      setNotice(
        isAdmin && payVerifyNow
          ? "Verified payment recorded into ledger."
          : "Customer payment submitted for Master Admin verification (not yet counted as received)."
      );
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record payment submission.");
    } finally {
      setBusy("");
    }
  }

  async function handleVerifyTx(paymentId: string, txId: string, decision: "VERIFY" | "REJECT", reason?: string) {
    setBusy(txId);
    setError("");
    setNotice("");
    try {
      await verifyPaymentTransaction(paymentId, txId, {
        decision,
        rejectionReason: reason,
      });
      setRejectTx(null);
      setRejectReason("");
      setNotice(decision === "VERIFY" ? "Payment verified and ledger updated." : "Payment submission rejected.");
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification action failed.");
    } finally {
      setBusy("");
    }
  }

  async function handleCreatePromise(e: FormEvent) {
    e.preventDefault();
    const rupees = Number(promAmountRupees);
    if (Number.isNaN(rupees) || rupees <= 0 || !promDate || !promStatement.trim()) {
      setError("Enter promised amount, promised date, and customer statement.");
      return;
    }
    if (!promiseKeyRef.current) promiseKeyRef.current = crypto.randomUUID();
    setBusy("create-promise");
    setError("");
    setNotice("");
    try {
      await createPaymentPromise({
        workId,
        promisedAmountPaise: Math.round(rupees * 100),
        promisedDate: promDate,
        customerStatement: promStatement.trim(),
        nextFollowUpDate: promFollowUp || undefined,
        remarks: promRemarks.trim(),
        idempotencyKey: promiseKeyRef.current,
      });
      promiseKeyRef.current = "";
      setPromiseOpen(false);
      setPromAmountRupees("");
      setPromDate("");
      setPromStatement("");
      setPromFollowUp("");
      setPromRemarks("");
      setNotice("Customer payment promise recorded (does not count as received payment).");
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment promise.");
    } finally {
      setBusy("");
    }
  }

  async function handlePromiseStatus(promise: PaymentPromiseItem, status: PromiseStatus) {
    setBusy(promise.id);
    setError("");
    try {
      await updatePaymentPromise(promise.id, { status });
      setNotice(`Promise ${promise.code} marked ${status.replaceAll("_", " ")}.`);
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update promise status.");
    } finally {
      setBusy("");
    }
  }

  async function handleSendReminder(milestone: PaymentRecordItem) {
    setBusy(`rem-${milestone.id}`);
    setError("");
    setNotice("");
    try {
      const res = await requestPaymentReminder(milestone.id);
      setNotice(
        res.approvalRequired
          ? `Payment reminder queued for Admin approval (${milestone.code}).`
          : `Payment reminder triggered (${milestone.code}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request payment reminder.");
    } finally {
      setBusy("");
    }
  }

  if (loading && !ledger) {
    return (
      <div className="rounded-card border border-border bg-surface p-6 text-xs text-muted flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading payment summary &amp; promises…
      </div>
    );
  }

  const summary = ledger?.summary;
  const milestones = ledger?.milestones || [];
  const promises = ledger?.promises || [];

  return (
    <div className="space-y-6">
      {/* 1. Customer Payment Summary */}
      <section className="rounded-card border border-border bg-surface p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-fg">
              <IndianRupee className="h-4 w-4 text-accent" /> Customer Payment Summary
            </h2>
            <p className="text-xs text-muted">
              Totals strictly reflect Master Admin verified transactions. Promises and pending proofs are excluded from received funds.
            </p>
          </div>
          {canReportPayments && (
            <div className="flex flex-wrap gap-2">
              {milestones.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPayOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg hover:bg-accent-hover"
                >
                  <ReceiptText className="h-3.5 w-3.5" /> Record Payment
                </button>
              )}
              <button
                type="button"
                onClick={() => setPromiseOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg hover:border-border-strong"
              >
                <HandCoins className="h-3.5 w-3.5 text-accent" /> Log Promise
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setAddMilestoneOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-2"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Milestone
                </button>
              )}
            </div>
          )}
        </div>

        {summary && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Project Value</p>
                <p className="mt-1 font-num text-sm font-extrabold text-fg">{inr(summary.totalProjectValuePaise)}</p>
              </div>
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Verified Received</p>
                <p className="mt-1 font-num text-sm font-extrabold text-success">{inr(summary.verifiedReceivedPaise)}</p>
              </div>
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Pending Balance</p>
                <p className="mt-1 font-num text-sm font-extrabold text-accent">{inr(summary.pendingAmountPaise)}</p>
              </div>
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Overdue</p>
                <p className="mt-1 font-num text-sm font-extrabold text-danger">{inr(summary.overdueAmountPaise)}</p>
              </div>
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Pending Review</p>
                <p className="mt-1 font-num text-sm font-extrabold text-warning">{inr(summary.pendingVerificationPaise)}</p>
              </div>
              <div className="rounded-control border border-border bg-surface-2/60 p-3">
                <p className="label-caps text-[10px]">Next Due</p>
                <p className="mt-1 font-num text-xs font-bold text-fg truncate">
                  {summary.nextDuePayment
                    ? `${inr(summary.nextDuePayment.remainingPaise)}${summary.nextDuePayment.dueDate ? ` · ${formatDate(summary.nextDuePayment.dueDate)}` : ""}`
                    : "None due"}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-muted">Verified Payment Completion</span>
                <span className="font-num font-bold text-fg">{summary.paymentCompletionPercent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-success transition-all"
                  style={{ width: `${summary.paymentCompletionPercent}%` }}
                />
              </div>
            </div>
          </>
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

        {/* Admin: Create Milestone Form */}
        {isAdmin && addMilestoneOpen && (
          <form onSubmit={handleCreateMilestone} className="space-y-3 rounded-control border border-border bg-surface-2/50 p-4">
            <p className="text-xs font-bold uppercase text-fg">Create Payment Milestone</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                placeholder="Milestone label (e.g. 50% Final Delivery)"
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={msAmountRupees}
                onChange={(e) => setMsAmountRupees(e.target.value)}
                placeholder="Amount Due (INR)"
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
              <input
                type="date"
                value={msDueDate}
                onChange={(e) => setMsDueDate(e.target.value)}
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
            </div>
            <input
              type="text"
              value={msNotes}
              onChange={(e) => setMsNotes(e.target.value)}
              placeholder="Milestone terms / notes (optional)"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy === "add-ms"} className="rounded-control bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-fg">
                Save Milestone
              </button>
              <button type="button" onClick={() => setAddMilestoneOpen(false)} className="rounded-control border border-border px-3 py-1.5 text-xs font-bold text-fg">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Record Payment Transaction Form */}
        {canReportPayments && payOpen && (
          <form onSubmit={handleSubmitPaymentTx} className="space-y-3 rounded-control border border-accent/30 bg-accent-soft/15 p-4">
            <p className="text-xs font-bold uppercase text-fg">
              {isAdmin ? "Record Payment Transaction" : "Submit Customer Payment for Verification"}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-muted">
                Milestone *
                <select
                  value={payMilestoneId}
                  onChange={(e) => setPayMilestoneId(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                >
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.paymentMilestone} (Rem {inr(Math.max(0, m.amountDuePaise - m.amountReceivedPaise))})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted">
                Amount (INR) *
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  placeholder="10000"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Method *
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                >
                  {["UPI", "BANK_TRANSFER", "CASH", "CARD", "CHEQUE", "GATEWAY", "OTHER"].map((m) => (
                    <option key={m} value={m}>{m.replaceAll("_", " ")}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted">
                Transaction / Reference #
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / UPI Ref"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Payment Date
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Link Payment Promise (optional)
                <select
                  value={payPromiseId}
                  onChange={(e) => setPayPromiseId(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                >
                  <option value="">None</option>
                  {promises
                    .filter((p) => ["OPEN", "PARTIALLY_FULFILLED", "OVERDUE"].includes(p.status))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {inr(p.promisedAmountPaise)} ({formatDate(p.promisedDate)})
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted">
                Proof Label / Filename (optional)
                <input
                  type="text"
                  value={payProofName}
                  onChange={(e) => setPayProofName(e.target.value)}
                  placeholder="e.g. gpay-receipt-dec02.png"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Proof URL / Note
                <input
                  type="text"
                  value={payProofRef}
                  onChange={(e) => setPayProofRef(e.target.value)}
                  placeholder="Reference description or shared link"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
            </div>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="Remarks (optional)"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
            />
            {isAdmin && (
              <label className="flex items-center gap-2 text-xs font-medium text-fg">
                <input
                  type="checkbox"
                  checked={payVerifyNow}
                  onChange={(e) => setPayVerifyNow(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Immediately mark verified and add to received ledger
              </label>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={busy === "submit-pay"} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">
                {busy === "submit-pay" ? "Submitting…" : isAdmin && payVerifyNow ? "Record Verified Payment" : "Submit for Admin Verification"}
              </button>
              <button type="button" onClick={() => setPayOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Record Promise Form */}
        {canReportPayments && promiseOpen && (
          <form onSubmit={handleCreatePromise} className="space-y-3 rounded-control border border-border bg-surface-2/50 p-4">
            <p className="text-xs font-bold uppercase text-fg">Record Customer Payment Promise</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-muted">
                Promised Amount (INR) *
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={promAmountRupees}
                  onChange={(e) => setPromAmountRupees(e.target.value)}
                  placeholder="10000"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Promised Date *
                <input
                  type="date"
                  required
                  value={promDate}
                  onChange={(e) => setPromDate(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Next Follow-up Date
                <input
                  type="date"
                  value={promFollowUp}
                  onChange={(e) => setPromFollowUp(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-muted">
              Customer Statement *
              <input
                type="text"
                required
                value={promStatement}
                onChange={(e) => setPromStatement(e.target.value)}
                placeholder='e.g. "Client confirmed ₹10,000 transfer on 10 December"'
                className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
            </label>
            <input
              type="text"
              value={promRemarks}
              onChange={(e) => setPromRemarks(e.target.value)}
              placeholder="Internal remarks (optional)"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy === "create-promise"} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">
                Save Payment Promise
              </button>
              <button type="button" onClick={() => setPromiseOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. Payment Milestones & Transaction History */}
      <section className="rounded-card border border-border bg-surface p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-fg">Payment Milestones &amp; Payment History</h3>
          <span className="text-xs text-muted">{milestones.length} milestone(s)</span>
        </div>

        {isAdmin && editingMilestone && (
          <form onSubmit={handleSaveMilestoneEdit} className="space-y-3 rounded-control border border-border bg-surface-2/60 p-4">
            <p className="text-xs font-bold text-fg">Edit Milestone — {editingMilestone.code}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={editMsTitle}
                onChange={(e) => setEditMsTitle(e.target.value)}
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
              <input
                type="number"
                required
                min="1"
                disabled={editingMilestone.status === "PAID"}
                value={editMsAmountRupees}
                onChange={(e) => setEditMsAmountRupees(e.target.value)}
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg disabled:opacity-50"
              />
              <input
                type="date"
                value={editMsDueDate}
                onChange={(e) => setEditMsDueDate(e.target.value)}
                className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
              />
            </div>
            <input
              type="text"
              value={editMsNotes}
              onChange={(e) => setEditMsNotes(e.target.value)}
              placeholder="Milestone notes"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy === "edit-ms"} className="rounded-control bg-accent px-3 py-1.5 text-xs font-bold text-accent-fg">
                Save Changes
              </button>
              <button type="button" onClick={() => setEditingMilestone(null)} className="rounded-control border border-border px-3 py-1.5 text-xs font-bold text-fg">
                Cancel
              </button>
            </div>
          </form>
        )}

        {milestones.length === 0 ? (
          <p className="text-xs text-muted">No payment milestones recorded for this Work Order yet.</p>
        ) : (
          <div className="space-y-3">
            {milestones.map((m) => {
              const txs = m.transactions || [];
              const remaining = Math.max(0, m.amountDuePaise - m.amountReceivedPaise);
              return (
                <div key={m.id} className="rounded-control border border-border bg-surface-2/30 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-fg">
                        {m.code} · {m.paymentMilestone}
                      </p>
                      <p className="mt-0.5 font-num text-xs text-muted">
                        Due {inr(m.amountDuePaise)} · Verified Paid <strong className="text-success">{inr(m.amountReceivedPaise)}</strong> · Remaining <strong className="text-fg">{inr(remaining)}</strong>
                        {m.dueDate ? ` · Due ${formatDate(m.dueDate)}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          m.status === "PAID"
                            ? "bg-success-soft text-success"
                            : m.status === "OVERDUE"
                              ? "bg-danger-soft text-danger"
                              : "bg-surface px-2 border border-border text-fg"
                        )}
                      >
                        {m.status.replaceAll("_", " ")}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMilestone(m);
                            setEditMsTitle(m.paymentMilestone);
                            setEditMsAmountRupees(String(m.amountDuePaise / 100));
                            setEditMsDueDate(m.dueDate ? m.dueDate.slice(0, 10) : "");
                            setEditMsNotes(m.notes || "");
                          }}
                          className="rounded border border-border bg-surface px-2 py-0.5 text-[10px] font-bold text-fg hover:bg-surface-2"
                        >
                          Edit
                        </button>
                      )}
                      {canReportPayments && remaining > 0 && (
                        <button
                          type="button"
                          disabled={busy === `rem-${m.id}`}
                          onClick={() => void handleSendReminder(m)}
                          className="inline-flex items-center gap-1 rounded bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent"
                        >
                          <Mail className="h-3 w-3" /> {isAdmin ? "Send Reminder" : "Request Reminder"}
                        </button>
                      )}
                    </div>
                  </div>

                  {txs.length > 0 && (
                    <div className="space-y-2 border-t border-border/70 pt-2.5">
                      {txs.map((tx) => (
                        <div key={tx.id} className="flex flex-col gap-2 rounded border border-border bg-surface px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-semibold text-fg">
                              {inr(tx.amountPaise)} · {tx.paymentMethod.replaceAll("_", " ")} {tx.referenceId ? `· Ref: ${tx.referenceId}` : ""}
                            </p>
                            <p className="text-[11px] text-muted">
                              Recorded by {tx.recordedByName || "Team"} on {formatDateTime(tx.paymentDate || tx.createdAt)}
                              {tx.proofName ? ` · Proof: ${tx.proofName}` : ""}
                              {tx.proofReference ? ` (${tx.proofReference})` : ""}
                            </p>
                            {tx.rejectionReason && (
                              <p className="text-[11px] text-danger">Rejection note: {tx.rejectionReason}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                tx.verificationStatus === "VERIFIED"
                                  ? "bg-success-soft text-success"
                                  : tx.verificationStatus === "REJECTED"
                                    ? "bg-danger-soft text-danger"
                                    : "bg-warning-soft text-warning"
                              )}
                            >
                              {tx.verificationStatus.replaceAll("_", " ")}
                            </span>
                            {isAdmin && tx.verificationStatus === "PENDING_VERIFICATION" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy === tx.id}
                                  onClick={() => void handleVerifyTx(m.id, tx.id, "VERIFY")}
                                  className="inline-flex items-center gap-1 rounded bg-success-soft px-2 py-1 text-[10px] font-bold text-success"
                                >
                                  <ShieldCheck className="h-3 w-3" /> Verify
                                </button>
                                <button
                                  type="button"
                                  disabled={busy === tx.id}
                                  onClick={() => setRejectTx({ paymentId: m.id, txId: tx.id })}
                                  className="inline-flex items-center gap-1 rounded bg-danger-soft px-2 py-1 text-[10px] font-bold text-danger"
                                >
                                  <XCircle className="h-3 w-3" /> Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                      {isAdmin && rejectTx?.paymentId === m.id && (
                        <div className="flex flex-wrap items-center gap-2 rounded bg-danger-soft/40 p-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Reason for rejecting this submission..."
                            className="flex-1 rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-fg"
                          />
                          <button
                            type="button"
                            onClick={() => void handleVerifyTx(rejectTx.paymentId, rejectTx.txId, "REJECT", rejectReason)}
                            className="rounded bg-danger px-2.5 py-1.5 text-xs font-bold text-white"
                          >
                            Confirm Reject
                          </button>
                          <button type="button" onClick={() => setRejectTx(null)} className="text-xs font-semibold text-muted">
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Customer Payment Promises */}
      <section className="rounded-card border border-border bg-surface p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-fg">
            <CalendarClock className="h-4 w-4 text-accent" /> Customer Payment Promises
          </h3>
          <span className="text-xs text-muted">{promises.length} logged</span>
        </div>

        {promises.length === 0 ? (
          <p className="text-xs text-muted">No customer payment promises recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {promises.map((p) => (
              <div key={p.id} className="rounded-control border border-border bg-surface-2/40 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-fg">
                    {p.code} · Promised {inr(p.promisedAmountPaise)} on {formatDate(p.promisedDate)}
                    {p.fulfilledAmountPaise > 0 ? ` · Fulfilled ${inr(p.fulfilledAmountPaise)}` : ""}
                  </p>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                      p.status === "FULFILLED"
                        ? "bg-success-soft text-success"
                        : p.status === "OVERDUE"
                          ? "bg-danger-soft text-danger"
                          : "bg-warning-soft text-warning"
                    )}
                  >
                    {p.status === "FULFILLED" ? <CheckCircle2 className="h-3 w-3" /> : p.status === "OVERDUE" ? <AlertTriangle className="h-3 w-3" /> : null}
                    {p.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="text-fg">&ldquo;{p.customerStatement}&rdquo;</p>
                <p className="text-[11px] text-muted">
                  Recorded by {p.recordedByName} on {formatDateTime(p.createdAt)}
                  {p.nextFollowUpDate ? ` · Next Follow-up: ${formatDate(p.nextFollowUpDate)}` : ""}
                  {p.remarks ? ` · Note: ${p.remarks}` : ""}
                </p>
                {isAdmin && ["OPEN", "OVERDUE", "PARTIALLY_FULFILLED"].includes(p.status) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={busy === p.id}
                      onClick={() => void handlePromiseStatus(p, "FULFILLED")}
                      className="rounded bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success"
                    >
                      Mark Fulfilled
                    </button>
                    <button
                      type="button"
                      disabled={busy === p.id}
                      onClick={() => void handlePromiseStatus(p, "CANCELLED")}
                      className="rounded bg-surface px-2 py-0.5 text-[10px] font-bold text-muted border border-border"
                    >
                      Cancel Promise
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
