"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  IndianRupee,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { getClients } from "@/lib/api/clients";
import {
  createPaymentRecord,
  getPaymentSummary,
  listPayments,
  requestPaymentReminder,
  updatePaymentRecord,
} from "@/lib/api/payments";
import { getWorks } from "@/lib/api/works";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Client,
  PaymentMethod,
  PaymentRecordItem,
  PaymentStatus,
  PaymentSummary,
  Work,
} from "@/lib/types";

const STATUS_STYLES: Record<PaymentStatus, string> = {
  PAID: "bg-success-soft text-success",
  PARTIALLY_PAID: "bg-warning-soft text-warning",
  UNPAID: "bg-surface-2 text-fg",
  OVERDUE: "bg-danger-soft text-danger",
  CANCELLED: "bg-surface-2 text-muted",
};

function formatINR(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function MasterAdminPaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecordItem[]>([]);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "All">("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create milestone modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [works, setWorks] = useState<Work[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [workId, setWorkId] = useState("");
  const [clientId, setClientId] = useState("");
  const [milestone, setMilestone] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [sendRequestEmail, setSendRequestEmail] = useState(true);

  // Record payment modal state
  const [editing, setEditing] = useState<PaymentRecordItem | null>(null);
  const [receivedRupees, setReceivedRupees] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [referenceId, setReferenceId] = useState("");
  const [verifyPayment, setVerifyPayment] = useState(true);
  const [sendReceiptEmail, setSendReceiptEmail] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        listPayments({ status: statusFilter, search: search.trim() || undefined, limit: 50 }),
        getPaymentSummary(),
      ]);
      setPayments(pRes.items);
      setSummary(sRes);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payment records.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function openCreateForm() {
    setCreateOpen((prev) => !prev);
    if (works.length === 0) getWorks().then(setWorks).catch(() => {});
    if (clients.length === 0) getClients().then(setClients).catch(() => {});
  }

  async function handleCreatePayment(event: FormEvent) {
    event.preventDefault();
    const rupees = Number(amountRupees);
    if (!milestone.trim() || Number.isNaN(rupees) || rupees <= 0) {
      setError("Enter a valid milestone label and INR amount.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await createPaymentRecord({
        workId: workId || undefined,
        clientId: clientId || undefined,
        paymentMilestone: milestone.trim(),
        amountDuePaise: Math.round(rupees * 100),
        dueDate: dueDate || undefined,
        sendRequestEmail,
      });
      setCreateOpen(false);
      setMilestone("");
      setAmountRupees("");
      setWorkId("");
      setClientId("");
      setNotice("Payment milestone created.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create payment milestone.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdatePayment(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const rupees = Number(receivedRupees);
    if (Number.isNaN(rupees) || rupees < 0) {
      setError("Enter a valid received INR amount.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await updatePaymentRecord(editing.id, {
        amountReceivedPaise: Math.round(rupees * 100),
        paymentMethod: method,
        referenceId: referenceId.trim(),
        verifyPayment,
        sendReceiptEmail,
      });
      setEditing(null);
      setNotice(`Payment ${editing.code} updated and verified.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update payment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendReminder(item: PaymentRecordItem) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestPaymentReminder(item.id);
      setNotice(`Payment reminder processed for ${item.clientName} (${item.code}).`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reminder.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-fg sm:text-2xl">Payments &amp; Milestones</h1>
          <p className="mt-1 text-sm text-muted">
            Track quotation advances, milestone invoices, verified receipts, overdue balances, and payment notifications.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void openCreateForm()}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" /> Add Milestone
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <p className="label-caps text-[10px]">Total Scheduled</p>
            <p className="mt-1 font-num text-xl font-extrabold text-fg">{formatINR(summary.totalDuePaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Total Verified Received</p>
            <p className="mt-1 font-num text-xl font-extrabold text-success">{formatINR(summary.totalReceivedPaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Outstanding Balance</p>
            <p className="mt-1 font-num text-xl font-extrabold text-accent">{formatINR(summary.outstandingPaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Overdue / Unpaid</p>
            <p className="mt-1 font-num text-xl font-extrabold text-danger">
              {summary.overdueCount} overdue · {summary.unpaidCount} pending
            </p>
          </Card>
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-card border border-success/30 bg-success-soft px-4 py-2.5 text-xs text-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft px-4 py-2.5 text-xs text-danger">
          {error}
        </p>
      )}

      {createOpen && (
        <Card>
          <form onSubmit={handleCreatePayment} className="space-y-3">
            <h2 className="text-sm font-extrabold text-fg">Create Payment Milestone</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-semibold text-muted">
                Linked Work Order (optional)
                <select
                  value={workId}
                  onChange={(e) => setWorkId(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                >
                  <option value="">Select work order…</option>
                  {works.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.clientName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted">
                Or Client
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                >
                  <option value="">Select client…</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company || c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted">
                Milestone Title *
                <input
                  type="text"
                  required
                  value={milestone}
                  onChange={(e) => setMilestone(e.target.value)}
                  placeholder="50% Advance Payment"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Amount Due (INR) *
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="25000"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Due Date
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                />
              </label>
              <label className="flex items-center gap-2 pt-5 text-xs font-medium text-fg">
                <input
                  type="checkbox"
                  checked={sendRequestEmail}
                  onChange={(e) => setSendRequestEmail(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Email client payment request
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg"
              >
                Create Milestone
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-control border border-border px-4 py-2 text-xs font-bold text-fg"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {editing && (
        <Card className="border-accent/40">
          <form onSubmit={handleUpdatePayment} className="space-y-3">
            <h2 className="text-sm font-extrabold text-fg">
              Record / Verify Payment — {editing.code} ({editing.clientName})
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-muted">
                Total Received (INR) — Due {formatINR(editing.amountDuePaise)}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={receivedRupees}
                  onChange={(e) => setReceivedRupees(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                />
              </label>
              <label className="text-xs font-semibold text-muted">
                Method
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                >
                  {["UPI", "BANK_TRANSFER", "CASH", "CARD", "CHEQUE", "GATEWAY", "OTHER"].map((m) => (
                    <option key={m} value={m}>
                      {m.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-muted">
                UTR / Transaction Reference
                <input
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="UTR / Cheque / Ref #"
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-fg">
                <input
                  type="checkbox"
                  checked={verifyPayment}
                  onChange={(e) => setVerifyPayment(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Mark Verified by Master Admin
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-fg">
                <input
                  type="checkbox"
                  checked={sendReceiptEmail}
                  onChange={(e) => setSendReceiptEmail(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Email client payment receipt
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg"
              >
                Save Payment Update
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-control border border-border px-4 py-2 text-xs font-bold text-fg"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["All", "UNPAID", "PARTIALLY_PAID", "OVERDUE", "PAID"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  statusFilter === st ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg"
                )}
              >
                {st.replaceAll("_", " ")}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, PMT code, work…"
            className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg sm:w-64"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading payment milestones…
          </div>
        ) : payments.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted">
            <IndianRupee className="mx-auto h-8 w-8 opacity-30" />
            <p className="mt-2 font-semibold text-fg">No payment milestones yet</p>
            <p>Milestones are auto-generated on quotation conversion or added manually above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase text-muted">
                  <th className="py-2.5 pr-3">Payment / Link</th>
                  <th className="py-2.5 pr-3">Client &amp; Milestone</th>
                  <th className="py-2.5 pr-3">Due / Received</th>
                  <th className="py-2.5 pr-3">Due Date</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {payments.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-fg">{item.code}</p>
                      <p className="text-[11px] text-muted">{item.workCode || item.quotationNumber || "Direct"}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-fg">{item.clientName}</p>
                      <p className="text-[11px] text-muted">{item.paymentMilestone}</p>
                    </td>
                    <td className="py-3 pr-3 font-num">
                      <p className="font-bold text-fg">{formatINR(item.amountDuePaise)}</p>
                      <p className="text-[11px] text-success">Paid: {formatINR(item.amountReceivedPaise)}</p>
                    </td>
                    <td className="py-3 pr-3 text-muted">
                      {item.dueDate ? formatDate(item.dueDate) : "—"}
                    </td>
                    <td className="py-3 pr-3">
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold", STATUS_STYLES[item.status])}>
                        {item.status.replaceAll("_", " ")}
                      </span>
                      {item.verifiedByName && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted">
                          <CheckCircle2 className="h-2.5 w-2.5 text-success" /> {item.verifiedByName}
                        </p>
                      )}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(item);
                          setReceivedRupees(String(item.amountReceivedPaise / 100));
                          setMethod(item.paymentMethod || "BANK_TRANSFER");
                          setReferenceId(item.referenceId || "");
                        }}
                        className="rounded bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-fg hover:border hover:border-border"
                      >
                        Record / Verify
                      </button>
                      {item.status !== "PAID" && item.status !== "CANCELLED" && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSendReminder(item)}
                          className="inline-flex items-center gap-1 rounded bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent"
                        >
                          <Mail className="h-3 w-3" /> Remind
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
