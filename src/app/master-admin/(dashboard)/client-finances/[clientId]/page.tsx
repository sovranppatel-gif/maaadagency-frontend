"use client";

import { FormEvent, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileText, RotateCcw } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import {
  downloadClientStatement,
  getClientFinanceAccount,
  type ClientFinanceDetail,
  type ClientFinancePromise,
} from "@/lib/api/clientFinances";
import { createPaymentPromise, updatePaymentPromise } from "@/lib/api/payments";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate, formatDateTime } from "@/lib/format";

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function pretty(value: string) {
  return value.replaceAll("_", " ").toLocaleLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase());
}

export default function ClientFinanceDetailPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = use(params);
  const [detail, setDetail] = useState<ClientFinanceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedWorkId, setSelectedWorkId] = useState("");
  const [promisedAmount, setPromisedAmount] = useState("");
  const [promisedDate, setPromisedDate] = useState("");
  const [nextFollowUpDate, setNextFollowUpDate] = useState("");
  const [customerStatement, setCustomerStatement] = useState("");
  const [remarks, setRemarks] = useState("");
  const [followUpDates, setFollowUpDates] = useState<Record<string, string>>({});
  const [promiseRemarks, setPromiseRemarks] = useState<Record<string, string>>({});
  const { push } = useToast();

  const load = useCallback(async () => {
    try {
      setDetail(await getClientFinanceAccount(clientId));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load client account.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    let active = true;
    getClientFinanceAccount(clientId)
      .then((account) => {
        if (!active) return;
        setDetail(account);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load client account.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [clientId]);

  useLiveSync(["client-finances", "payments", "bills", "receipts", "works"], () => {
    void load();
  });

  async function savePromise(event: FormEvent) {
    event.preventDefault();
    const amountPaise = Math.round(Number(promisedAmount) * 100);
    if (!selectedWorkId || !Number.isSafeInteger(amountPaise) || amountPaise < 1 || !promisedDate || customerStatement.trim().length < 2) {
      setError("Select a work order and enter a valid amount, promised date, and customer statement.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await createPaymentPromise({
        workId: selectedWorkId,
        promisedAmountPaise: amountPaise,
        promisedDate,
        nextFollowUpDate: nextFollowUpDate || undefined,
        customerStatement: customerStatement.trim(),
        remarks: remarks.trim() || undefined,
        idempotencyKey: crypto.randomUUID(),
      });
      setPromisedAmount("");
      setPromisedDate("");
      setNextFollowUpDate("");
      setCustomerStatement("");
      setRemarks("");
      push({ kind: "success", title: "Promise recorded", description: "The promise is tracked separately from verified payments." });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save payment promise.");
    } finally {
      setSaving(false);
    }
  }

  async function updatePromise(promise: ClientFinancePromise) {
    setSaving(true);
    setError("");
    try {
      await updatePaymentPromise(promise.id, {
        nextFollowUpDate: followUpDates[promise.id] || undefined,
        remarks: promiseRemarks[promise.id] || undefined,
      });
      push({ kind: "success", title: "Promise updated", description: "Follow-up details saved." });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update promise.");
    } finally {
      setSaving(false);
    }
  }

  async function cancelPromise(promise: ClientFinancePromise) {
    const reason = window.prompt("Reason for cancelling this promise:");
    if (!reason?.trim()) return;
    setSaving(true);
    setError("");
    try {
      await updatePaymentPromise(promise.id, { status: "CANCELLED", remarks: reason.trim() });
      push({ kind: "success", title: "Promise cancelled", description: "The promise remains in the audit history." });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not cancel promise.");
    } finally {
      setSaving(false);
    }
  }

  async function exportStatement(format: "csv" | "pdf") {
    try {
      const blob = await downloadClientStatement(clientId, format);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${(detail?.client.company || detail?.client.name || "client").replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}-statement.${format}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not export client statement.");
    }
  }

  if (loading && !detail) return <p className="py-16 text-center text-sm text-muted">Loading client account…</p>;
  if (!detail) return <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft p-4 text-sm text-danger">{error || "Client account not found."}</p>;

  const activePromises = detail.promises.filter((promise) => !["FULFILLED", "CANCELLED"].includes(promise.status));

  return (
    <div className="space-y-6">
      <Link href="/master-admin/client-finances" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Client finances</Link>
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="text-xl font-bold">{detail.client.company || detail.client.name}</h2><p className="mt-1 text-sm text-muted">{detail.client.name}{detail.client.email ? ` · ${detail.client.email}` : ""}{detail.client.phone ? ` · ${detail.client.phone}` : ""}</p><p className="mt-1 text-xs text-muted">Client since {formatDate(detail.client.createdAt)}</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void exportStatement("csv")} className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2"><Download className="h-4 w-4" />CSV statement</button>
            <button type="button" onClick={() => void exportStatement("pdf")} className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2"><FileText className="h-4 w-4" />PDF statement</button>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card><p className="text-lg font-bold">{formatINR(detail.account.totalContractValuePaise)}</p><p className="mt-1 text-xs text-muted">Contract value</p></Card>
        <Card><p className="text-lg font-bold">{formatINR(detail.account.totalBilledPaise)}</p><p className="mt-1 text-xs text-muted">Billed</p></Card>
        <Card><p className="text-lg font-bold text-success">{formatINR(detail.account.verifiedReceivedPaise)}</p><p className="mt-1 text-xs text-muted">Verified received</p></Card>
        <Card><p className="text-lg font-bold text-danger">{formatINR(detail.account.outstandingBalancePaise)}</p><p className="mt-1 text-xs text-muted">Outstanding</p></Card>
        <Card><p className="text-lg font-bold text-danger">{formatINR(detail.account.overdueAmountPaise)}</p><p className="mt-1 text-xs text-muted">Overdue scheduled dues</p></Card>
      </div>
      {detail.account.pendingVerificationPaise > 0 && <p className="rounded-control border border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">Pending verification: {formatINR(detail.account.pendingVerificationPaise)} — excluded from received totals.</p>}

      <Card>
        <CardHeader title="Work & due schedule" subtitle="Balances reconcile against accepted contracts, approved manual values, and approved final bills." />
        {detail.works.length === 0 ? <p className="text-sm text-muted">No assigned work orders.</p> : <div className="grid gap-3 lg:grid-cols-2">{detail.works.map((work) => <div key={work.workId} className="rounded-control border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><Link href={`/master-admin/work/${work.workId}`} className="font-semibold hover:text-accent">{work.workCode || work.title}</Link><p className="mt-1 text-xs text-muted">{work.service} · {pretty(work.status)}</p></div><p className="text-right text-sm font-bold">{formatINR(work.outstandingBalancePaise)}<span className="block text-xs font-normal text-muted">outstanding</span></p></div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs"><div><span className="block text-muted">Contract</span><strong>{formatINR(work.contractValuePaise)}</strong></div><div><span className="block text-muted">Verified</span><strong>{formatINR(work.verifiedReceivedPaise)}</strong></div><div><span className="block text-muted">Overdue</span><strong className="text-danger">{formatINR(work.overdueAmountPaise)}</strong></div></div>
          {work.nextDuePayment && <p className="mt-3 text-xs text-muted">Next due: {work.nextDuePayment.paymentMilestone} · {formatDate(work.nextDuePayment.dueDate)} · {formatINR(work.nextDuePayment.remainingPaise)}</p>}
          {work.finalBill && <Link href={`/master-admin/invoices/${work.finalBill.id}`} className="mt-3 inline-flex text-xs font-semibold text-accent hover:underline">{work.finalBill.invoiceNumber || work.finalBill.code} · {pretty(work.finalBill.status)} · Outstanding {formatINR(work.finalBill.outstandingBalancePaise)}</Link>}
        </div>)}</div>}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Payment history" subtitle="Only verified payments count toward received balance; reversals appear as negative ledger entries." />
          {detail.payments.length === 0 ? <p className="text-sm text-muted">No payment records.</p> : <div className="space-y-3">{detail.payments.map((payment) => <div key={payment.id} className="rounded-control border border-border p-3"><div className="flex justify-between gap-2"><div><p className="font-semibold">{payment.code} · {payment.workCode || "Account"}</p><p className="mt-1 text-xs text-muted">{payment.milestone} · Due {formatDate(payment.dueDate)}</p></div><p className="text-sm font-bold">{formatINR(payment.amountReceivedPaise)}<span className="block text-xs font-normal text-muted">of {formatINR(payment.amountDuePaise)}</span></p></div>{payment.transactions.map((transaction) => <div key={transaction.id} className="mt-2 flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-xs"><span className="text-muted">{transaction.entryType === "REVERSAL" && <RotateCcw className="mr-1 inline h-3 w-3" />}{transaction.paymentMethod} · {transaction.referenceId || "No reference"} · {formatDateTime(transaction.paymentDate || "")}</span><span className={transaction.entryType === "REVERSAL" ? "font-semibold text-danger" : "font-semibold"}>{transaction.entryType === "REVERSAL" ? "−" : ""}{formatINR(transaction.amountPaise)} · {transaction.verificationStatus}</span></div>)}</div>)}</div>}
        </Card>

        <Card>
          <CardHeader title="Invoices" subtitle="Credit notes and invoice balances are shown separately from work contract balances." />
          {detail.invoices.length === 0 ? <p className="text-sm text-muted">No final bills or invoices.</p> : <div className="space-y-3">{detail.invoices.map((invoice) => <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border p-3"><div><Link href={`/master-admin/invoices/${invoice.id}`} className="font-semibold hover:text-accent">{invoice.invoiceNumber || invoice.code}</Link><p className="mt-1 text-xs text-muted">{invoice.workCode} · {pretty(invoice.status)} · {formatDate(invoice.issueDate)}</p>{invoice.creditNotesPaise > 0 && <p className="mt-1 text-xs text-warning">Credit notes {formatINR(invoice.creditNotesPaise)}</p>}</div><div className="text-right"><p className="font-semibold">{formatINR(invoice.totalPaise)}</p><p className="mt-1 text-xs text-muted">Due {formatINR(invoice.outstandingBalancePaise)}</p></div></div>)}</div>}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Record a payment promise" subtitle="Promises are follow-up commitments, not payment entries or received funds." />
          <form onSubmit={savePromise} className="space-y-3">
            <label className="block text-xs font-semibold text-muted">Work order<select required value={selectedWorkId} onChange={(event) => setSelectedWorkId(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg"><option value="">Select a work order</option>{detail.works.map((work) => <option key={work.workId} value={work.workId}>{work.workCode || work.title}</option>)}</select></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-muted">Promised amount (₹)<input required inputMode="decimal" value={promisedAmount} onChange={(event) => setPromisedAmount(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label><label className="text-xs font-semibold text-muted">Promised date<input required type="date" value={promisedDate} onChange={(event) => setPromisedDate(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label></div>
            <label className="block text-xs font-semibold text-muted">Customer statement<textarea required minLength={2} maxLength={2000} value={customerStatement} onChange={(event) => setCustomerStatement(event.target.value)} rows={2} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-muted">Next follow-up<input type="date" value={nextFollowUpDate} onChange={(event) => setNextFollowUpDate(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label><label className="text-xs font-semibold text-muted">Internal remarks<input value={remarks} onChange={(event) => setRemarks(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label></div>
            <button type="submit" disabled={saving || detail.works.length === 0} className="rounded-control bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg disabled:opacity-50">{saving ? "Saving…" : "Record promise"}</button>
          </form>
        </Card>
        <Card>
          <CardHeader title="Promises & follow-ups" subtitle={`${activePromises.length} open or partially fulfilled promise(s); fulfilled amounts update through verified payments.`} />
          {detail.promises.length === 0 ? <p className="text-sm text-muted">No payment promises recorded.</p> : <div className="space-y-3">{detail.promises.map((promise) => <PromiseCard key={promise.id} promise={promise} saving={saving} followUpDate={followUpDates[promise.id] || ""} remarks={promiseRemarks[promise.id] || ""} onDateChange={(value) => setFollowUpDates((current) => ({ ...current, [promise.id]: value }))} onRemarksChange={(value) => setPromiseRemarks((current) => ({ ...current, [promise.id]: value }))} onSave={() => void updatePromise(promise)} onCancel={() => void cancelPromise(promise)} />)}</div>}
        </Card>
      </div>
    </div>
  );
}

function PromiseCard({
  promise,
  saving,
  followUpDate,
  remarks,
  onDateChange,
  onRemarksChange,
  onSave,
  onCancel,
}: {
  promise: ClientFinancePromise;
  saving: boolean;
  followUpDate: string;
  remarks: string;
  onDateChange: (value: string) => void;
  onRemarksChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const remainingPaise = Math.max(0, promise.promisedAmountPaise - promise.fulfilledAmountPaise);
  return <div className="rounded-control border border-border p-3">
    <div className="flex flex-wrap justify-between gap-2"><div><p className="font-semibold">{promise.code} · {promise.workCode}</p><p className="mt-1 text-xs text-muted">{promise.customerStatement}</p></div><span className="h-fit rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning">{pretty(promise.status)}</span></div>
    <p className="mt-2 text-xs text-muted">Remaining {formatINR(remainingPaise)} · Promised {formatDate(promise.promisedDate)}{promise.reviewedByName ? ` · Reviewed by ${promise.reviewedByName}` : ""}</p>
    {promise.status !== "CANCELLED" && promise.status !== "FULFILLED" && <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
      <input type="date" aria-label="Next follow-up date" value={followUpDate || promise.nextFollowUpDate?.slice(0, 10) || ""} onChange={(event) => onDateChange(event.target.value)} className="rounded-control border border-border bg-surface px-2 py-2 text-xs" />
      <input aria-label="Promise remarks" placeholder="Follow-up remarks" value={remarks} onChange={(event) => onRemarksChange(event.target.value)} className="rounded-control border border-border bg-surface px-2 py-2 text-xs" />
      <button type="button" disabled={saving} onClick={onSave} className="rounded-control border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">Save</button>
      <button type="button" disabled={saving} onClick={onCancel} className="rounded-control px-2 py-2 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-50">Cancel</button>
    </div>}
  </div>;
}
