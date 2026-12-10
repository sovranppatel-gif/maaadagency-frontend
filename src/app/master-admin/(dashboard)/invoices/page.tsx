"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, FileText, IndianRupee, Search } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { listFinalBills, type InvoiceListItem, type InvoiceSummary } from "@/lib/api/bills";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate } from "@/lib/format";

const EMPTY_SUMMARY: InvoiceSummary = {
  totalInvoices: 0,
  pendingApproval: 0,
  issuedInvoices: 0,
  invoiceValuePaise: 0,
  verifiedPaidPaise: 0,
  outstandingBalancePaise: 0,
};

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function prettyStatus(status: string) {
  return status.replaceAll("_", " ").toLocaleLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase());
}

function invoiceStatusClass(status: string) {
  if (["ISSUED", "SENT"].includes(status)) return "bg-success-soft text-success";
  if (status === "PENDING_APPROVAL") return "bg-warning-soft text-warning";
  if (status === "CANCELLED") return "bg-surface-2 text-muted";
  return "bg-accent-soft text-accent";
}

function InvoicesPageContent() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<InvoiceListItem[]>([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(() => {
    const value = searchParams.get("status") || "";
    return ["DRAFT", "PENDING_APPROVAL", "CHANGES_REQUESTED", "APPROVED", "ISSUED", "SENT", "CANCELLED"].includes(value) ? value : "";
  });
  const [paymentStatus, setPaymentStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listFinalBills({
        page,
        limit: 20,
        search: search.trim() || undefined,
        status: status || undefined,
        paymentStatus: paymentStatus || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      setItems(result.items);
      setSummary(result.summary);
      setTotalPages(result.meta.totalPages);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load invoices.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status, paymentStatus, from, to]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  useLiveSync(["bills", "invoices", "payments", "works"], () => {
    void load();
  });

  function resetFilters() {
    setSearch("");
    setStatus("");
    setPaymentStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center gap-3">
          <span className="rounded-xl bg-accent-soft p-3 text-accent"><FileText className="h-5 w-5" /></span>
          <div><p className="text-2xl font-bold">{summary.totalInvoices}</p><p className="text-xs text-muted">Active invoices / bills</p></div>
        </Card>
        <Card className="flex items-center gap-3">
          <span className="rounded-xl bg-warning-soft p-3 text-warning"><FileText className="h-5 w-5" /></span>
          <div><p className="text-2xl font-bold">{summary.pendingApproval}</p><p className="text-xs text-muted">Awaiting approval</p></div>
        </Card>
        <Card className="flex items-center gap-3">
          <span className="rounded-xl bg-success-soft p-3 text-success"><IndianRupee className="h-5 w-5" /></span>
          <div><p className="text-lg font-bold">{formatINR(summary.verifiedPaidPaise)}</p><p className="text-xs text-muted">Verified payments received</p></div>
        </Card>
        <Card className="flex items-center gap-3">
          <span className="rounded-xl bg-danger-soft p-3 text-danger"><IndianRupee className="h-5 w-5" /></span>
          <div><p className="text-lg font-bold">{formatINR(summary.outstandingBalancePaise)}</p><p className="text-xs text-muted">Outstanding balance</p></div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Invoices & final bills"
          subtitle="Review billing status, verified payments, and outstanding balances."
          action={<Link href="/master-admin/receipts" className="text-sm font-semibold text-accent hover:underline">Payment receipts</Link>}
        />
        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="relative xl:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search invoice, client, work…" className="w-full rounded-control border border-border bg-surface px-9 py-2.5 text-sm outline-none focus:border-accent" />
          </label>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="rounded-control border border-border bg-surface px-3 py-2.5 text-sm">
            <option value="">All invoice statuses</option>
            {["DRAFT", "PENDING_APPROVAL", "CHANGES_REQUESTED", "APPROVED", "ISSUED", "SENT", "CANCELLED"].map((value) => <option key={value} value={value}>{prettyStatus(value)}</option>)}
          </select>
          <select value={paymentStatus} onChange={(event) => { setPaymentStatus(event.target.value); setPage(1); }} className="rounded-control border border-border bg-surface px-3 py-2.5 text-sm">
            <option value="">All payment statuses</option>
            {["UNPAID", "PARTIALLY_PAID", "FULLY_PAID"].map((value) => <option key={value} value={value}>{prettyStatus(value)}</option>)}
          </select>
          <div className="flex gap-2 xl:col-span-5">
            <label className="flex items-center gap-2 text-xs text-muted">From <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} className="rounded-control border border-border bg-surface px-2 py-2 text-sm text-fg" /></label>
            <label className="flex items-center gap-2 text-xs text-muted">To <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} className="rounded-control border border-border bg-surface px-2 py-2 text-sm text-fg" /></label>
            <button type="button" onClick={resetFilters} className="ml-auto px-3 text-xs font-semibold text-muted hover:text-fg">Clear filters</button>
          </div>
        </div>
        {error && <p role="alert" className="mb-4 rounded-control border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-3 py-3">Invoice / Work</th><th className="px-3 py-3">Client</th><th className="px-3 py-3">Date</th><th className="px-3 py-3">Invoice status</th><th className="px-3 py-3">Payment status</th><th className="px-3 py-3 text-right">Total</th><th className="px-3 py-3 text-right">Outstanding</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? <tr><td colSpan={8} className="px-3 py-12 text-center text-muted">Loading invoices…</td></tr>
                : items.length === 0 ? <tr><td colSpan={8} className="px-3 py-12 text-center text-muted">No invoices match these filters.</td></tr>
                  : items.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-surface-2/50">
                      <td className="px-3 py-3"><Link href={`/master-admin/invoices/${invoice.id}`} className="font-semibold text-fg hover:text-accent">{invoice.invoiceNumber || invoice.code}</Link><p className="mt-1 text-xs text-muted">{invoice.workCode || "Work order"}</p></td>
                      <td className="px-3 py-3"><p className="font-medium">{invoice.customerDetails?.company || invoice.clientName}</p><p className="mt-1 text-xs text-muted">{invoice.customerDetails?.name}</p></td>
                      <td className="px-3 py-3 text-muted">{formatDate(invoice.issueDate)}</td>
                      <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${invoiceStatusClass(invoice.status)}`}>{prettyStatus(invoice.status)}</span></td>
                      <td className="px-3 py-3"><span className="text-xs font-semibold text-muted">{prettyStatus(invoice.paymentStatusLabel)}</span>{invoice.overdueAmountPaise > 0 && <p className="mt-1 text-xs font-semibold text-danger">Overdue {formatINR(invoice.overdueAmountPaise)}</p>}</td>
                      <td className="px-3 py-3 text-right font-medium">{formatINR(invoice.totals.grandTotalPaise)}</td>
                      <td className="px-3 py-3 text-right font-semibold">{formatINR(invoice.outstandingBalancePaise)}</td>
                      <td className="px-3 py-3 text-right"><Link aria-label={`View ${invoice.invoiceNumber || invoice.code}`} href={`/master-admin/invoices/${invoice.id}`} className="inline-flex rounded-control p-2 text-muted hover:bg-surface-2 hover:text-fg"><ArrowRight className="h-4 w-4" /></Link></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm">
          <span className="text-muted">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button>
            <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Next</button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading invoices…</div>}>
      <InvoicesPageContent />
    </Suspense>
  );
}
