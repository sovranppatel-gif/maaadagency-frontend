"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import {
  getPaymentReceiptPdf,
  issuePaymentReceipt,
  listEligibleReceipts,
  listReceipts,
  type EligiblePaymentTransaction,
  type PaymentReceiptItem,
  type ReceiptStatus,
} from "@/lib/api/receipts";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function statusStyle(status: ReceiptStatus) {
  if (status === "REVERSED") return "bg-danger-soft text-danger";
  if (status === "PARTIALLY_REVERSED") return "bg-warning-soft text-warning";
  return "bg-success-soft text-success";
}

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<PaymentReceiptItem[]>([]);
  const [eligible, setEligible] = useState<EligiblePaymentTransaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ReceiptStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const filters = { page, limit: 20, search: search.trim() || undefined };
      const [receiptPage, eligiblePage] = await Promise.all([
        listReceipts({ ...filters, status: status || undefined }),
        listEligibleReceipts(filters),
      ]);
      setReceipts(receiptPage.items);
      setEligible(eligiblePage.items);
      setTotalPages(Math.max(receiptPage.meta.totalPages, eligiblePage.meta.totalPages));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load payment receipts.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(timer);
  }, [load]);

  useLiveSync(["receipts", "payments", "bills"], () => {
    void load();
  });

  async function issueReceipt(payment: EligiblePaymentTransaction) {
    const key = `${payment.paymentRecordId}:${payment.transactionId}`;
    setIssuing(key);
    setError("");
    setNotice("");
    try {
      const receipt = await issuePaymentReceipt(payment.paymentRecordId, payment.transactionId);
      setNotice(`${receipt.receiptNumber} issued. It remains linked to the verified payment and will be marked if reversed.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not issue receipt.");
    } finally {
      setIssuing("");
    }
  }

  async function downloadReceipt(receipt: PaymentReceiptItem) {
    try {
      const blob = await getPaymentReceiptPdf(receipt.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${receipt.receiptNumber}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download receipt PDF.");
    }
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-control border border-success/20 bg-success-soft px-4 py-3 text-sm text-success">{notice}</p>}
      <Card>
        <CardHeader title="Payment receipts" subtitle="Issue one receipt per verified payment transaction. Reversals preserve the original receipt and update its status." />
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search receipt, client, work, reference…" className="w-full rounded-control border border-border bg-surface px-9 py-2.5 text-sm outline-none focus:border-accent" />
          </label>
          <select value={status} onChange={(event) => { setStatus(event.target.value as ReceiptStatus | ""); setPage(1); }} className="rounded-control border border-border bg-surface px-3 py-2.5 text-sm">
            <option value="">All receipt statuses</option>
            <option value="ISSUED">Issued</option>
            <option value="PARTIALLY_REVERSED">Partially reversed</option>
            <option value="REVERSED">Reversed</option>
          </select>
        </div>
        <h3 className="mb-2 text-sm font-bold">Verified payments without receipts</h3>
        {loading ? <p className="py-8 text-center text-sm text-muted">Loading verified payments…</p> : eligible.length === 0 ? <p className="rounded-control bg-surface-2 p-4 text-sm text-muted">No unreceipted verified transactions match this search.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted"><tr><th className="py-3">Payment</th><th className="py-3">Client / work</th><th className="py-3">Payment date</th><th className="py-3 text-right">Amount</th><th /></tr></thead>
              <tbody className="divide-y divide-border">{eligible.map((payment) => {
                const key = `${payment.paymentRecordId}:${payment.transactionId}`;
                return <tr key={key}><td className="py-3"><p className="font-semibold">{payment.paymentCode}</p><p className="mt-1 text-xs text-muted">{payment.paymentMethod} · {payment.referenceId || "No reference"}</p></td><td className="py-3"><p className="font-medium">{payment.clientName}</p><p className="mt-1 text-xs text-muted">{payment.workCode || "—"}</p></td><td className="py-3 text-muted">{formatDate(payment.paymentDate)}</td><td className="py-3 text-right font-semibold">{formatINR(payment.amountPaise)}</td><td className="py-3 text-right"><button type="button" disabled={Boolean(issuing)} onClick={() => void issueReceipt(payment)} className="rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg disabled:opacity-50">{issuing === key ? "Issuing…" : "Issue receipt"}</button></td></tr>;
              })}</tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Issued receipt history" subtitle="Receipt documents are immutable; status reflects any verified reversal." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted"><tr><th className="py-3">Receipt</th><th className="py-3">Client / work</th><th className="py-3">Issued</th><th className="py-3">Status</th><th className="py-3 text-right">Amount</th><th /></tr></thead>
            <tbody className="divide-y divide-border">
              {loading ? <tr><td colSpan={6} className="py-10 text-center text-muted">Loading receipt history…</td></tr>
                : receipts.length === 0 ? <tr><td colSpan={6} className="py-10 text-center text-muted">No issued receipts found.</td></tr>
                  : receipts.map((receipt) => <tr key={receipt.id}><td className="py-3"><p className="font-semibold">{receipt.receiptNumber}</p><p className="mt-1 text-xs text-muted">{receipt.invoiceNumber || "No linked invoice"}</p></td><td className="py-3"><p className="font-medium">{receipt.clientName}</p><p className="mt-1 text-xs text-muted">{receipt.workCode || "—"}</p></td><td className="py-3 text-muted">{formatDateTime(receipt.issuedAt)}</td><td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(receipt.status)}`}>{receipt.status.replaceAll("_", " ")}</span>{receipt.reversedAmountPaise > 0 && <p className="mt-1 text-xs text-danger">Reversed {formatINR(receipt.reversedAmountPaise)}</p>}</td><td className="py-3 text-right font-semibold">{formatINR(receipt.amountPaise)}</td><td className="py-3 text-right"><button type="button" onClick={() => void downloadReceipt(receipt)} aria-label={`Download ${receipt.receiptNumber}`} className="rounded-control p-2 text-muted hover:bg-surface-2 hover:text-fg"><Download className="h-4 w-4" /></button></td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm">
          <span className="text-muted">Page {page} of {totalPages}</span>
          <div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Next</button></div>
        </div>
      </Card>
    </div>
  );
}
