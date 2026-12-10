"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileText, RotateCcw } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import {
  addBillCreditNote,
  approveFinalBill,
  getFinalBill,
  getFinalBillPdfBlob,
  issueFinalBill,
  requestFinalBillChanges,
  sendFinalBillEmail,
  submitFinalBill,
  type InvoiceDetailResponse,
} from "@/lib/api/bills";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function prettyStatus(status: string) {
  return status.replaceAll("_", " ").toLocaleLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase());
}

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [detail, setDetail] = useState<InvoiceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    try {
      setDetail(await getFinalBill(id));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load invoice.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    getFinalBill(id)
      .then((response) => {
        if (!active) return;
        setDetail(response);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load invoice.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  useLiveSync(["bills", "invoices", "payments", "works"], () => {
    void reload();
  });

  async function runAction(action: () => Promise<unknown>, successMessage: string) {
    setSaving(true);
    setNotice("");
    try {
      await action();
      await reload();
      setNotice(successMessage);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The invoice action failed.");
    } finally {
      setSaving(false);
    }
  }

  async function downloadPdf() {
    setSaving(true);
    setError("");
    try {
      const blob = await getFinalBillPdfBlob(id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${detail?.invoice.invoiceNumber || detail?.invoice.code || "invoice"}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download the invoice PDF.");
    } finally {
      setSaving(false);
    }
  }

  async function addCreditNote() {
    const rupees = window.prompt("Credit note amount in rupees:");
    if (rupees === null) return;
    const amountPaise = Math.round(Number(rupees) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) {
      setError("Enter a valid credit note amount.");
      return;
    }
    const reason = window.prompt("Reason for this credit note:");
    if (!reason || reason.trim().length < 3) {
      setError("A credit note reason is required.");
      return;
    }
    await runAction(
      () => addBillCreditNote(id, { amountPaise, reason: reason.trim(), idempotencyKey: crypto.randomUUID() }),
      "Credit note recorded."
    );
  }

  async function emailInvoice() {
    const recipientEmail = window.prompt("Recipient email (leave blank to use the client billing email):", detail?.client?.email || "");
    if (recipientEmail === null) return;
    if (recipientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      setError("Enter a valid recipient email.");
      return;
    }
    await runAction(
      () => sendFinalBillEmail(id, { recipientEmail: recipientEmail || undefined, idempotencyKey: crypto.randomUUID() }),
      "Invoice email queued."
    );
  }

  if (loading && !detail) return <p className="py-16 text-center text-sm text-muted">Loading invoice…</p>;
  if (!detail) return <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft p-4 text-sm text-danger">{error || "Invoice not found."}</p>;

  const invoice = detail.invoice;
  const canDownload = ["APPROVED", "ISSUED", "SENT"].includes(invoice.status);
  const billActions = (
    <div className="flex flex-wrap gap-2">
      {["DRAFT", "CHANGES_REQUESTED"].includes(invoice.status) && (
        <>
          <Link href={`/master-admin/work/${encodeURIComponent(invoice.workId)}`} className="rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2">Edit draft</Link>
          <button type="button" disabled={saving} onClick={() => void runAction(
            () => submitFinalBill(id, crypto.randomUUID()),
            "Invoice submitted for approval."
          )} className="rounded-control bg-accent px-3 py-2 text-sm font-semibold text-accent-fg disabled:opacity-50">Submit for approval</button>
        </>
      )}
      {invoice.status === "PENDING_APPROVAL" && (
        <>
          <button type="button" disabled={saving} onClick={() => void runAction(() => approveFinalBill(id), "Invoice approved.")} className="rounded-control bg-success px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve</button>
          <button type="button" disabled={saving} onClick={() => {
            const note = window.prompt("Reason or requested changes:");
            if (note?.trim()) void runAction(() => requestFinalBillChanges(id, note.trim()), "Changes requested.");
          }} className="rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2">Request changes</button>
        </>
      )}
      {invoice.status === "APPROVED" && (
        <button type="button" disabled={saving} onClick={() => {
          if (window.confirm("Issue this invoice and allocate its official invoice number?")) {
            void runAction(() => issueFinalBill(id, { idempotencyKey: crypto.randomUUID() }), "Invoice issued.");
          }
        }} className="rounded-control bg-accent px-3 py-2 text-sm font-semibold text-accent-fg disabled:opacity-50">Issue invoice</button>
      )}
      {["ISSUED", "SENT"].includes(invoice.status) && (
        <>
          <button type="button" disabled={saving} onClick={() => void addCreditNote()} className="rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2">Add credit note</button>
          <button type="button" disabled={saving} onClick={() => void emailInvoice()} className="rounded-control bg-accent px-3 py-2 text-sm font-semibold text-accent-fg disabled:opacity-50">Send invoice email</button>
        </>
      )}
      <button type="button" disabled={saving || !canDownload} onClick={() => void downloadPdf()} className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2 disabled:opacity-40"><Download className="h-4 w-4" /> PDF</button>
    </div>
  );

  return (
    <div className="space-y-6">
      <Link href="/master-admin/invoices" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Invoices</Link>
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-control border border-success/20 bg-success-soft px-4 py-3 text-sm text-success">{notice}</p>}
      <Card>
        <CardHeader
          title={invoice.invoiceNumber || invoice.code}
          subtitle={`${invoice.customerDetails?.company || invoice.clientName} · ${invoice.workCode || "Work order"}`}
          action={<span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">{prettyStatus(invoice.status)}</span>}
        />
        {billActions}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Invoice details" subtitle={`Version ${invoice.version} · Issued ${formatDate(invoice.issueDate)}`} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted"><tr><th className="py-3">Service / item</th><th className="py-3 text-right">Qty</th><th className="py-3 text-right">Rate</th><th className="py-3 text-right">Total</th></tr></thead>
              <tbody className="divide-y divide-border">
                {invoice.lineItems.map((item) => <tr key={item.id || `${item.serviceName}-${item.totalPaise}`}><td className="py-3"><p className="font-semibold">{item.serviceName}</p>{item.description && <p className="mt-1 text-xs text-muted">{item.description}</p>}</td><td className="py-3 text-right">{(item.quantityMilli / 1000).toLocaleString("en-IN")} {item.unit}</td><td className="py-3 text-right">{formatINR(item.unitRatePaise)}</td><td className="py-3 text-right font-semibold">{formatINR(item.totalPaise || 0)}</td></tr>)}
              </tbody>
            </table>
          </div>
          <div className="ml-auto mt-5 max-w-sm space-y-2 border-t border-border pt-4 text-sm">
            <p className="flex justify-between"><span className="text-muted">Subtotal</span><span>{formatINR(invoice.totals.subtotalPaise)}</span></p>
            <p className="flex justify-between"><span className="text-muted">Discount</span><span>- {formatINR(invoice.totals.discountPaise)}</span></p>
            <p className="flex justify-between"><span className="text-muted">Tax</span><span>{formatINR(invoice.totals.taxPaise)}</span></p>
            <p className="flex justify-between border-t border-border pt-2 font-bold"><span>Invoice total</span><span>{formatINR(invoice.totals.grandTotalPaise)}</span></p>
            {invoice.creditNotesPaise > 0 && <p className="flex justify-between text-warning"><span>Credit notes issued</span><span>- {formatINR(invoice.creditNotesPaise)}</span></p>}
            <p className="flex justify-between"><span className="text-muted">Verified payments</span><span>- {formatINR(invoice.verifiedPaidPaise)}</span></p>
            <p className="flex justify-between text-base font-bold text-danger"><span>Outstanding</span><span>{formatINR(invoice.outstandingBalancePaise)}</span></p>
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Client & work" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold">{detail.client?.company || detail.client?.name || invoice.clientName}</p>
              {detail.client?.email && <p className="text-muted">{detail.client.email}</p>}
              <p className="pt-2 text-muted">Work: {detail.work?.code || invoice.workCode}</p>
              <p className="text-muted">Status: {detail.work?.status?.replaceAll("_", " ") || "—"}</p>
              {detail.quotation?.quotationNumber && <p className="text-muted">Quote: {detail.quotation.quotationNumber} v{detail.quotation.version}</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Credit note history" />
            {invoice.creditNotes.length === 0 ? <p className="text-sm text-muted">No credit notes issued.</p> : <div className="space-y-3">{invoice.creditNotes.map((note) => <div key={note.id} className="border-b border-border pb-3 last:border-0"><p className="font-semibold">{note.noteNumber} · {formatINR(note.amountPaise)}</p><p className="mt-1 text-xs text-muted">{note.reason}</p><p className="mt-1 text-xs text-muted">{note.issuedByName} · {formatDate(note.issuedAt)}</p></div>)}</div>}
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Payment history" subtitle="Verified payments and reversals are shown with their audit entries." />
        {detail.paymentHistory.length === 0 ? <p className="text-sm text-muted">No payment milestones linked to this invoice yet.</p> : <div className="space-y-4">{detail.paymentHistory.map((record) => <div key={record.id} className="rounded-control border border-border p-4"><div className="flex flex-wrap justify-between gap-2"><div><p className="font-semibold">{record.code} · {record.milestone}</p><p className="mt-1 text-xs text-muted">Due {formatDate(record.dueDate)}</p></div><p className="font-semibold">{formatINR(record.amountDuePaise)}</p></div><div className="mt-3 space-y-2">{record.transactions.map((transaction) => <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-sm"><span className="text-muted">{transaction.entryType === "REVERSAL" ? <RotateCcw className="mr-1 inline h-3.5 w-3.5" /> : <FileText className="mr-1 inline h-3.5 w-3.5" />}{transaction.paymentMethod} · {transaction.referenceId || "No reference"} · {formatDateTime(transaction.paymentDate || "")}</span><span className={`font-semibold ${transaction.entryType === "REVERSAL" ? "text-danger" : ""}`}>{transaction.entryType === "REVERSAL" ? "−" : ""}{formatINR(transaction.amountPaise)}</span></div>)}</div></div>)}</div>}
      </Card>
      <Card>
        <CardHeader title="Invoice audit history" />
        {invoice.history.length === 0 ? <p className="text-sm text-muted">No audit entries.</p> : <div className="divide-y divide-border">{invoice.history.slice().reverse().map((entry) => <div key={entry.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><p className="font-semibold">{prettyStatus(entry.action)}</p><p className="mt-1 text-xs text-muted">{entry.actorName || "System"}{entry.note ? ` · ${entry.note}` : ""}</p></div><span className="text-xs text-muted">{formatDateTime(entry.timestamp || "")}</span></div>)}</div>}
      </Card>
    </div>
  );
}
