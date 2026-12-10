"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowRight, IndianRupee, Search } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import {
  listClientFinanceAccounts,
  listFinanceReminders,
  type ClientFinanceRisk,
  type ClientFinanceSummary,
  type FinanceReminder,
  type ClientFinanceListSummary,
} from "@/lib/api/clientFinances";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate } from "@/lib/format";

const EMPTY: ClientFinanceListSummary = {
  clientCount: 0,
  contractValuePaise: 0,
  verifiedReceivedPaise: 0,
  pendingVerificationPaise: 0,
  outstandingBalancePaise: 0,
  overdueAmountPaise: 0,
  overdueClientCount: 0,
  promiseCount: 0,
};

function formatINR(paise: number) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function riskStyle(status: ClientFinanceRisk) {
  if (status === "OVERDUE") return "bg-danger-soft text-danger";
  if (status === "FOLLOW_UP") return "bg-warning-soft text-warning";
  if (status === "OUTSTANDING") return "bg-accent-soft text-accent";
  return "bg-success-soft text-success";
}

function ClientFinancesPageContent() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<ClientFinanceSummary[]>([]);
  const [summary, setSummary] = useState(EMPTY);
  const [reminders, setReminders] = useState<FinanceReminder[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ClientFinanceRisk | "">("");
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get("overdueOnly") === "true");
  const [outstandingOnly, setOutstandingOnly] = useState(searchParams.get("outstandingOnly") === "true");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [result, queue] = await Promise.all([
        listClientFinanceAccounts({
          page,
          limit: 20,
          search: search.trim() || undefined,
          status: status || undefined,
          overdueOnly: overdueOnly || undefined,
          outstandingOnly: outstandingOnly || undefined,
        }),
        listFinanceReminders(),
      ]);
      setItems(result.items);
      setSummary(result.summary);
      setTotalPages(result.meta.totalPages);
      setReminders(queue);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load client financial accounts.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status, overdueOnly, outstandingOnly]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(timer);
  }, [load]);

  useLiveSync(["client-finances", "payments", "bills", "receipts", "clients", "works"], () => {
    void load();
  });

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><p className="text-2xl font-bold">{summary.clientCount}</p><p className="mt-1 text-xs text-muted">Client accounts</p></Card>
        <Card><p className="text-lg font-bold">{formatINR(summary.contractValuePaise)}</p><p className="mt-1 text-xs text-muted">Contract value</p></Card>
        <Card><p className="text-lg font-bold">{formatINR(summary.outstandingBalancePaise)}</p><p className="mt-1 text-xs text-muted">Outstanding balance</p></Card>
        <Card><p className="text-lg font-bold text-danger">{formatINR(summary.overdueAmountPaise)}</p><p className="mt-1 text-xs text-muted">{summary.overdueClientCount} overdue accounts</p></Card>
      </div>

      <Card>
        <CardHeader title="Dues & promise reminder queue" subtitle="Promised amounts are tracked separately and are never counted as verified payments." />
        {reminders.length === 0 ? <p className="rounded-control bg-surface-2 p-4 text-sm text-muted">No overdue payment or promise follow-up reminders.</p> : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {reminders.slice(0, 9).map((reminder, index) => <Link key={`${reminder.type}-${reminder.promiseId || reminder.workId}-${index}`} href={`/master-admin/client-finances/${reminder.clientId}`} className="flex items-center justify-between gap-3 rounded-control border border-border p-3 hover:bg-surface-2">
              <span className="flex min-w-0 items-center gap-2"><AlertTriangle className={`h-4 w-4 shrink-0 ${reminder.type === "OVERDUE_PAYMENT" ? "text-danger" : "text-warning"}`} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{reminder.clientName}</span><span className="block text-xs text-muted">{reminder.type === "OVERDUE_PAYMENT" ? "Overdue installment" : "Promise follow-up"} · {reminder.workCode || "Account"}</span></span></span>
              <span className="shrink-0 text-right"><span className="block text-sm font-bold">{formatINR(reminder.amountPaise)}</span><span className="text-xs text-muted">{formatDate(reminder.dueDate || undefined)}</span></span>
            </Link>)}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Client financial accounts" subtitle="Live balances use approved contract values and verified net payments; pending submissions and promises remain separate." />
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="relative min-w-[240px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search client or company…" className="w-full rounded-control border border-border bg-surface px-9 py-2.5 text-sm outline-none focus:border-accent" />
          </label>
          <select value={status} onChange={(event) => { setStatus(event.target.value as ClientFinanceRisk | ""); setPage(1); }} className="rounded-control border border-border bg-surface px-3 py-2.5 text-sm">
            <option value="">All account statuses</option>
            <option value="OVERDUE">Overdue</option>
            <option value="FOLLOW_UP">Promise follow-up</option>
            <option value="OUTSTANDING">Outstanding</option>
            <option value="CLEAR">Clear</option>
          </select>
          <button type="button" aria-pressed={overdueOnly} onClick={() => { setOverdueOnly((value) => !value); setPage(1); }} className={`rounded-control border px-3 py-2 text-sm font-semibold ${overdueOnly ? "border-danger bg-danger-soft text-danger" : "border-border text-muted"}`}>Overdue only</button>
          <button type="button" aria-pressed={outstandingOnly} onClick={() => { setOutstandingOnly((value) => !value); setPage(1); }} className={`rounded-control border px-3 py-2 text-sm font-semibold ${outstandingOnly ? "border-accent bg-accent-soft text-accent" : "border-border text-muted"}`}>Outstanding only</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted"><tr><th className="py-3">Client</th><th className="py-3">Account status</th><th className="py-3 text-right">Contract</th><th className="py-3 text-right">Received</th><th className="py-3 text-right">Outstanding</th><th className="py-3 text-right">Overdue</th><th className="py-3">Next due</th><th /></tr></thead>
            <tbody className="divide-y divide-border">
              {loading ? <tr><td colSpan={8} className="py-12 text-center text-muted">Loading client accounts…</td></tr>
                : items.length === 0 ? <tr><td colSpan={8} className="py-12 text-center text-muted">No accounts match these filters.</td></tr>
                  : items.map((account) => <tr key={account.clientId} className="hover:bg-surface-2/50">
                    <td className="py-3"><Link href={`/master-admin/client-finances/${account.clientId}`} className="font-semibold hover:text-accent">{account.clientName}</Link><p className="mt-1 text-xs text-muted">{account.company || account.clientCode} · {account.worksCount} work orders</p></td>
                    <td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${riskStyle(account.riskStatus)}`}>{account.riskStatus.replaceAll("_", " ")}</span>{account.openPromiseCount > 0 && <p className="mt-1 text-xs text-muted">{account.openPromiseCount} open promise(s)</p>}</td>
                    <td className="py-3 text-right">{formatINR(account.totalContractValuePaise)}</td>
                    <td className="py-3 text-right font-medium">{formatINR(account.verifiedReceivedPaise)}{account.pendingVerificationPaise > 0 && <p className="text-xs text-warning">{formatINR(account.pendingVerificationPaise)} pending</p>}</td>
                    <td className="py-3 text-right font-semibold">{formatINR(account.outstandingBalancePaise)}</td>
                    <td className="py-3 text-right font-semibold text-danger">{formatINR(account.overdueAmountPaise)}</td>
                    <td className="py-3 text-muted">{formatDate(account.nextDueDate || undefined)}</td>
                    <td className="py-3 text-right"><Link aria-label={`Open ${account.clientName} account`} href={`/master-admin/client-finances/${account.clientId}`} className="inline-flex rounded-control p-2 text-muted hover:bg-surface-2 hover:text-fg"><ArrowRight className="h-4 w-4" /></Link></td>
                  </tr>)}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm"><span className="text-muted">Page {page} of {totalPages}</span><div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Previous</button><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} className="rounded-control border border-border px-3 py-1.5 font-semibold disabled:opacity-40">Next</button></div></div>
      </Card>
      <p className="flex items-start gap-2 text-xs text-muted"><IndianRupee className="mt-0.5 h-4 w-4 shrink-0" />Payments awaiting verification are not included in received totals. Promise amounts are planning records only and never reduce receivables.</p>
    </div>
  );
}

export default function ClientFinancesPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading client finances…</div>}>
      <ClientFinancesPageContent />
    </Suspense>
  );
}
