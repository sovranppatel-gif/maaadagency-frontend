"use client";

import { FormEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { BarChart } from "@/components/master-admin/charts/BarChart";
import { Card } from "@/components/master-admin/ui/Card";
import {
  createPaymentRecord,
  getPaymentDashboard,
  getWorkPaymentLedger,
  listPendingPaymentTransactions,
  recordPaymentTransaction,
  recordWorkPaymentTransaction,
  reversePaymentTransaction,
  uploadPaymentProof,
  downloadPaymentProof,
  verifyPaymentTransaction,
} from "@/lib/api/payments";
import { getWorkFinalBill } from "@/lib/api/bills";
import { useLiveSync } from "@/lib/live-sync";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  PaymentDashboardAccount,
  PaymentDashboardData,
  PaymentDashboardStatus,
  PaymentMethod,
  PendingPaymentTransaction,
  WorkPaymentLedger,
} from "@/lib/types";
import type { WorkFinalBillResponse } from "@/lib/api/bills";

const WORK_STATUSES = [
  "UNASSIGNED",
  "ASSIGNED",
  "IN_PROGRESS",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "APPROVED",
  "COMPLETED",
] as const;

const PAYMENT_STATUSES: Array<{ value: PaymentDashboardStatus; label: string }> = [
  { value: "UNPAID", label: "Unpaid" },
  { value: "PARTIALLY_PAID", label: "Partially paid" },
  { value: "FULLY_PAID", label: "Fully paid" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "PENDING_VERIFICATION", label: "Pending verification" },
  { value: "NEEDS_RECONCILIATION", label: "Needs reconciliation" },
];

const STATUS_STYLES: Record<PaymentDashboardStatus, string> = {
  UNPAID: "bg-surface-2 text-muted",
  PARTIALLY_PAID: "bg-warning-soft text-warning",
  FULLY_PAID: "bg-success-soft text-success",
  OVERDUE: "bg-danger-soft text-danger",
  PENDING_VERIFICATION: "bg-accent-soft text-accent",
  NEEDS_RECONCILIATION: "bg-danger-soft text-danger",
};

const DEFAULT_FILTERS = {
  search: "",
  clientId: "",
  workStatus: "",
  paymentStatus: "" as PaymentDashboardStatus | "",
  from: "",
  to: "",
  overdueOnly: false,
  pendingVerificationOnly: false,
  sort: "created-desc",
};

function formatINR(paise: number | null | undefined) {
  return `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatCompactINR(paise: number) {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 })}`;
}

function statusLabel(status: PaymentDashboardStatus) {
  return PAYMENT_STATUSES.find((item) => item.value === status)?.label || status.replaceAll("_", " ");
}

function workStatusLabel(status: string) {
  return status.replaceAll("_", " ").toLocaleLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase());
}

function paymentProgressColor(status: PaymentDashboardStatus) {
  if (status === "FULLY_PAID") return "bg-success";
  if (status === "OVERDUE" || status === "NEEDS_RECONCILIATION") return "bg-danger";
  return "bg-accent";
}

function MasterAdminPaymentsPageContent() {
  const searchParams = useSearchParams();
  const [dashboard, setDashboard] = useState<PaymentDashboardData | null>(null);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    pendingVerificationOnly: searchParams.get("pendingVerificationOnly") === "true",
    overdueOnly: searchParams.get("overdueOnly") === "true",
  }));
  const [page, setPage] = useState(1);
  const [year, setYear] = useState(new Date().getUTCFullYear());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingTransactions, setPendingTransactions] = useState<PendingPaymentTransaction[]>([]);
  const [pendingQueueTotal, setPendingQueueTotal] = useState(0);
  const [pendingQueuePage, setPendingQueuePage] = useState(1);
  const [pendingQueuePages, setPendingQueuePages] = useState(1);
  const [pendingQueueError, setPendingQueueError] = useState("");
  const [pendingQueueLoading, setPendingQueueLoading] = useState(false);

  const [selected, setSelected] = useState<PaymentDashboardAccount | null>(null);
  const [ledger, setLedger] = useState<WorkPaymentLedger | null>(null);
  const [billResponse, setBillResponse] = useState<WorkFinalBillResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [recordFormOpen, setRecordFormOpen] = useState(false);
  const [milestoneFormOpen, setMilestoneFormOpen] = useState(false);
  const [milestoneId, setMilestoneId] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [referenceId, setReferenceId] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentType, setPaymentType] = useState<"ADVANCE" | "PARTIAL" | "FINAL">("PARTIAL");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofAssetId, setProofAssetId] = useState("");
  const [paymentRemarks, setPaymentRemarks] = useState("");
  const [verifyNow, setVerifyNow] = useState(true);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneAmount, setMilestoneAmount] = useState("");
  const [milestoneDueDate, setMilestoneDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionNotice, setActionNotice] = useState("");
  const [rejecting, setRejecting] = useState<{ paymentId: string; transactionId: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [reversing, setReversing] = useState<{ paymentId: string; transactionId: string; amountPaise: number } | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [proofPreview, setProofPreview] = useState<{ url: string; name: string; mimeType: string } | null>(null);
  const transactionRequestRef = useRef<{ key: string; signature: string } | null>(null);
  const reverseRequestRef = useRef<{ key: string; signature: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPaymentDashboard({
        page,
        limit: 12,
        year,
        search: filters.search.trim() || undefined,
        clientId: filters.clientId || undefined,
        workStatus: filters.workStatus || undefined,
        paymentStatus: filters.paymentStatus || undefined,
        overdueOnly: filters.overdueOnly || undefined,
        pendingVerificationOnly: filters.pendingVerificationOnly || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        sort: filters.sort,
      });
      setDashboard(result);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payment dashboard.");
    } finally {
      setLoading(false);
    }
  }, [filters, page, year]);

  const loadPendingQueue = useCallback(async (page = 1) => {
    setPendingQueueLoading(true);
    try {
      const result = await listPendingPaymentTransactions(page);
      setPendingTransactions(result.items);
      setPendingQueueTotal(result.meta.total);
      setPendingQueuePage(result.meta.page);
      setPendingQueuePages(result.meta.totalPages);
      setPendingQueueError("");
    } catch (err) {
      setPendingQueueError(err instanceof Error ? err.message : "Could not load pending payment verification.");
    } finally {
      setPendingQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard();
      void loadPendingQueue();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadDashboard, loadPendingQueue]);

  useLiveSync(["payments", "bills", "receipts", "works", "quotations", "purchase-orders", "client-finances"], () => {
    void loadDashboard();
    void loadPendingQueue(pendingQueuePage);
  });

  const loadDetails = useCallback(async (work: PaymentDashboardAccount) => {
    setSelected(work);
    setLedger(null);
    setBillResponse(null);
    setDetailLoading(true);
    setDetailError("");
    setActionNotice("");
    try {
      const [workLedger, bill] = await Promise.all([
        getWorkPaymentLedger(work.workId),
        getWorkFinalBill(work.workId),
      ]);
      setLedger(workLedger);
      setBillResponse(bill);
      setMilestoneId((current) =>
        current && workLedger.milestones.some((item) => item.id === current)
          ? current
          : workLedger.milestones[0]?.id || "__unscheduled__"
      );
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not load work payment details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const refreshSelected = useCallback(async () => {
    if (selected) await loadDetails(selected);
    await loadDashboard();
    await loadPendingQueue();
  }, [loadDashboard, loadDetails, loadPendingQueue, selected]);

  async function openPendingDetails(workId: string, workCode: string) {
    try {
      const current = dashboard?.items.find((item) => item.workId === workId);
      const result = current ? null : await getPaymentDashboard({ search: workCode, limit: 100 });
      const row = current || result?.items.find((item) => item.workId === workId);
      if (row) openDetails(row, "transactions");
      else setPendingQueueError("The related work account could not be loaded.");
    } catch (err) {
      setPendingQueueError(err instanceof Error ? err.message : "Could not load the related work account.");
    }
  }

  function updateFilter<K extends keyof typeof DEFAULT_FILTERS>(
    key: K,
    value: (typeof DEFAULT_FILTERS)[K]
  ) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  async function handleRecordPayment(event: FormEvent) {
    event.preventDefault();
    const selectedMilestone = ledger?.milestones.find((item) => item.id === milestoneId);
    const rupees = Number(amountRupees);
    const amountPaise = Math.round(rupees * 100);
    const contractAvailable = ledger
      ? Math.max(0, ledger.summary.pendingAmountPaise - ledger.summary.pendingVerificationPaise)
      : 0;
    const milestonePending = selectedMilestone?.transactions
      ?.filter((item) => item.verificationStatus === "PENDING_VERIFICATION" && item.entryType !== "REVERSAL")
      .reduce((sum, item) => sum + item.amountPaise, 0) || 0;
    const milestoneAvailable = selectedMilestone
      ? Math.max(0, selectedMilestone.amountDuePaise - selectedMilestone.amountReceivedPaise - milestonePending)
      : contractAvailable;
    const availablePaise = Math.min(contractAvailable, milestoneAvailable);
    if (!selected || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      setDetailError("Enter a valid payment amount in INR.");
      return;
    }
    if (amountPaise > availablePaise) {
      setDetailError(`Payment exceeds the available balance of ${formatINR(availablePaise)}.`);
      return;
    }
    let uploadedProofId = proofAssetId;
    if (proofFile && !uploadedProofId) {
      try {
        const uploaded = await uploadPaymentProof(selected.workId, proofFile);
        uploadedProofId = uploaded.id;
        setProofAssetId(uploaded.id);
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : "Could not upload payment proof.");
        return;
      }
    }
    const allocationId = selectedMilestone?.id || "__unscheduled__";
    const signature = JSON.stringify([selected.workId, allocationId, paymentType, amountPaise, paymentMethod, referenceId.trim(), paymentDate, verifyNow, uploadedProofId, paymentRemarks.trim()]);
    if (transactionRequestRef.current?.signature !== signature) {
      transactionRequestRef.current = { key: crypto.randomUUID(), signature };
    }
    setSaving(true);
    setDetailError("");
    setActionNotice("");
    try {
      const payload = {
        amountPaise,
        paymentType,
        paymentMethod,
        referenceId: referenceId.trim(),
        paymentDate: paymentDate ? `${paymentDate}T00:00:00.000Z` : undefined,
        verifyNow,
        sendReceiptEmail: false,
        proofAssetId: uploadedProofId || undefined,
        notes: paymentRemarks.trim(),
        idempotencyKey: transactionRequestRef.current.key,
      };
      if (selectedMilestone) await recordPaymentTransaction(selectedMilestone.id, payload);
      else await recordWorkPaymentTransaction(selected.workId, payload);
      transactionRequestRef.current = null;
      setAmountRupees("");
      setReferenceId("");
      setPaymentDate("");
      setProofFile(null);
      setProofAssetId("");
      setPaymentRemarks("");
      setRecordFormOpen(false);
      setActionNotice(verifyNow ? "Transaction recorded and verified." : "Transaction submitted for verification.");
      await refreshSelected();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not record payment transaction.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateMilestone(event: FormEvent) {
    event.preventDefault();
    const rupees = Number(milestoneAmount);
    if (!selected || !milestoneTitle.trim() || !Number.isFinite(rupees) || rupees <= 0) {
      setDetailError("Enter a milestone description and a valid INR amount.");
      return;
    }
    setSaving(true);
    setDetailError("");
    setActionNotice("");
    try {
      await createPaymentRecord({
        workId: selected.workId,
        paymentMilestone: milestoneTitle.trim(),
        amountDuePaise: Math.round(rupees * 100),
        dueDate: milestoneDueDate ? `${milestoneDueDate}T00:00:00.000Z` : undefined,
        sendRequestEmail: false,
      });
      setMilestoneTitle("");
      setMilestoneAmount("");
      setMilestoneDueDate("");
      setMilestoneFormOpen(false);
      setActionNotice("Payment milestone added.");
      await refreshSelected();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not add payment milestone.");
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(paymentId: string, transactionId: string, decision: "VERIFY" | "REJECT" = "VERIFY", reason = "") {
    setSaving(true);
    setDetailError("");
    setActionNotice("");
    try {
      await verifyPaymentTransaction(paymentId, transactionId, {
        decision,
        rejectionReason: reason,
        sendReceiptEmail: false,
      });
      setActionNotice(decision === "VERIFY" ? "Payment transaction verified." : "Payment report rejected.");
      setRejecting(null);
      setRejectionReason("");
      await refreshSelected();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not verify this transaction.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReverse() {
    if (!reversing || reversalReason.trim().length < 3) return;
    setSaving(true);
    setDetailError("");
    setActionNotice("");
    const signature = JSON.stringify([reversing.paymentId, reversing.transactionId, reversing.amountPaise, reversalReason.trim()]);
    if (reverseRequestRef.current?.signature !== signature) {
      reverseRequestRef.current = { key: crypto.randomUUID(), signature };
    }
    try {
      await reversePaymentTransaction(reversing.paymentId, reversing.transactionId, {
        amountPaise: reversing.amountPaise,
        reason: reversalReason.trim(),
        idempotencyKey: reverseRequestRef.current.key,
      });
      reverseRequestRef.current = null;
      setActionNotice("Payment reversal recorded in the audit history.");
      setReversing(null);
      setReversalReason("");
      await refreshSelected();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not reverse this transaction.");
    } finally {
      setSaving(false);
    }
  }

  async function openProof(proofId: string, name: string, mimeType = "application/pdf") {
    try {
      const blob = await downloadPaymentProof(proofId);
      const url = URL.createObjectURL(new Blob([blob], { type: mimeType }));
      setProofPreview({ url, name, mimeType });
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not open payment proof.");
    }
  }

  function openDetails(work: PaymentDashboardAccount, action: "details" | "record" | "transactions" = "details") {
    setRecordFormOpen(action === "record");
    setMilestoneFormOpen(false);
    setAmountRupees("");
    setPaymentDate("");
    setReferenceId("");
    setPaymentType("PARTIAL");
    setProofFile(null);
    setProofAssetId("");
    setPaymentRemarks("");
    transactionRequestRef.current = null;
    void loadDetails(work);
  }

  const recordableWorkAccounts = dashboard?.items || [];
  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview.url);
    };
  }, [proofPreview]);

  const selectedMilestone = ledger?.milestones.find((item) => item.id === milestoneId);
  const currentContractAvailablePaise = ledger
    ? Math.max(0, ledger.summary.pendingAmountPaise - ledger.summary.pendingVerificationPaise)
    : 0;
  const currentMilestonePendingPaise = selectedMilestone?.transactions
    ?.filter((item) => item.verificationStatus === "PENDING_VERIFICATION" && item.entryType !== "REVERSAL")
    .reduce((sum, item) => sum + item.amountPaise, 0) || 0;
  const currentAllocationAvailablePaise = selectedMilestone
    ? Math.max(0, selectedMilestone.amountDuePaise - selectedMilestone.amountReceivedPaise - currentMilestonePendingPaise)
    : currentContractAvailablePaise;
  const currentAvailablePaise = Math.min(currentContractAvailablePaise, currentAllocationAvailablePaise);
  const enteredAmountPaise = Math.max(0, Math.round(Number(amountRupees || 0) * 100));

  const summary = dashboard?.summary;
  const collectionChart = (dashboard?.monthlyCollections || []).map((item) => ({
    label: item.label,
    value: item.amountPaise,
  }));
  const currentYear = new Date().getUTCFullYear();

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-fg sm:text-2xl">Payments</h1>
          <p className="mt-1 text-sm text-muted">
            Work-based financial overview of contracts, verified cash collections and outstanding balances.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2 disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Refresh
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-card border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{error}</span>
          <button type="button" onClick={() => void loadDashboard()} className="font-bold underline">Retry</button>
        </div>
      )}
      {actionNotice && <p role="status" className="rounded-card border border-success/30 bg-success-soft px-4 py-3 text-xs font-semibold text-success">{actionNotice}</p>}
      {summary && (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Card className="p-4">
            <p className="label-caps text-[10px]">Total Contract Value</p>
            <p className="mt-1 font-num text-xl font-extrabold text-fg">{formatINR(summary.totalContractValuePaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Scheduled dues: {formatINR(summary.totalScheduledDuesPaise)}</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Total Verified Collections</p>
            <p className="mt-1 font-num text-xl font-extrabold text-success">{formatINR(summary.totalVerifiedCollectionsPaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Verified net transactions; pending entries excluded.</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Total Outstanding Balance</p>
            <p className="mt-1 font-num text-xl font-extrabold text-accent">{formatINR(summary.totalOutstandingBalancePaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Contract balance after verified collections.</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Overdue Amount</p>
            <p className="mt-1 font-num text-xl font-extrabold text-danger">{formatINR(summary.totalOverduePaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Unpaid scheduled installments past due.</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Pending Verification</p>
            <p className="mt-1 font-num text-xl font-extrabold text-warning">{formatINR(summary.totalPendingVerificationPaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Not counted as received until verified.</p>
          </Card>
          <Card className="p-4">
            <p className="label-caps text-[10px]">Current Month Collections</p>
            <p className="mt-1 font-num text-xl font-extrabold text-fg">{formatINR(summary.currentMonthCollectionsPaise)}</p>
            <p className="mt-1 text-[11px] text-muted">Verified cash movement, net of reversals.</p>
          </Card>
        </section>
      )}

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-fg">Monthly Cash Collections</h2>
            <p className="text-[11px] text-muted">Verified transactions minus verified reversals. This is cash movement, not accounting revenue.</p>
          </div>
          <select
            aria-label="Collection chart year"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="rounded-control border border-border bg-surface px-3 py-2 text-xs font-semibold text-fg"
          >
            {[currentYear, currentYear - 1].map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
        {loading && !dashboard ? (
          <div className="flex h-48 items-center justify-center text-xs text-muted"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading collections…</div>
        ) : (
          <BarChart
            data={collectionChart}
            height={205}
            valueFormatter={formatCompactINR}
            color="var(--accent)"
          />
        )}
      </Card>

      <Card className="p-4">
        <details open>
          <summary className="cursor-pointer list-none text-sm font-extrabold text-fg">
            Pending verification
            <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning">
              {pendingQueueLoading ? "…" : pendingQueueTotal}
            </span>
            <span className="ml-2 text-[11px] font-normal text-muted">Review submitted payment reports; only verified entries count as collected.</span>
          </summary>
          {pendingQueueError && <p role="alert" className="mt-3 text-xs text-danger">{pendingQueueError}</p>}
          {pendingQueueLoading ? (
            <div className="flex items-center justify-center py-7 text-xs text-muted"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading submissions…</div>
          ) : pendingTransactions.length ? (
            <div className="mt-3 divide-y divide-border">
              {pendingTransactions.map(({ paymentId, paymentCode, workId, workCode, clientName, transaction }) => {
                const key = `${paymentId}:${transaction.id}`;
                return (
                  <article key={key} className="grid gap-3 py-3 text-xs lg:grid-cols-[1fr_auto] lg:items-center">
                    <div className="min-w-0">
                      <p className="font-bold text-fg">{clientName} · {workCode || "Work order"} · {paymentCode} · {formatINR(transaction.amountPaise)}</p>
                      <p className="text-[11px] text-muted">
                        {transaction.paymentType || "PARTIAL"} · {transaction.paymentMethod.replaceAll("_", " ")} · Ref {transaction.referenceId || "—"} · {formatDateTime(transaction.paymentDate)} · Submitted by {transaction.recordedByName || "—"}
                      </p>
                      {transaction.notes && <p className="mt-1 text-[11px] text-muted">Remarks: {transaction.notes}</p>}
                      {transaction.proofAssetId && (
                        <button type="button" onClick={() => void openProof(transaction.proofAssetId!, transaction.proofName || "Payment proof")} className="mt-1 font-bold text-accent underline">
                          View proof · {transaction.proofName || "attachment"}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={saving} onClick={() => void handleVerify(paymentId, transaction.id)} className="rounded-control bg-success-soft px-3 py-2 font-bold text-success disabled:opacity-50">Verify</button>
                      <button type="button" disabled={saving} onClick={() => { setRejecting(rejecting?.paymentId === paymentId && rejecting.transactionId === transaction.id ? null : { paymentId, transactionId: transaction.id }); setRejectionReason(""); }} className="rounded-control bg-danger-soft px-3 py-2 font-bold text-danger disabled:opacity-50">Reject</button>
                      <button type="button" onClick={() => void openPendingDetails(workId, workCode)} className="rounded-control border border-border px-3 py-2 font-bold text-fg">Details</button>
                    </div>
                    {rejecting && rejecting.paymentId === paymentId && rejecting.transactionId === transaction.id && (
                      <form className="flex flex-col gap-2 rounded-card bg-surface p-3 lg:col-span-2 lg:flex-row" onSubmit={(event) => {
                        event.preventDefault();
                        void handleVerify(paymentId, transaction.id, "REJECT", rejectionReason);
                      }}>
                        <input required minLength={3} maxLength={1000} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Required rejection reason" className="min-w-0 flex-1 rounded-control border border-border bg-bg px-3 py-2 text-xs text-fg" />
                        <button type="submit" disabled={saving || rejectionReason.trim().length < 3} className="rounded-control bg-danger px-3 py-2 font-bold text-white disabled:opacity-50">{saving ? "Saving…" : "Confirm rejection"}</button>
                      </form>
                    )}
                  </article>
                );
              })}
              {pendingQueuePages > 1 && (
                <div className="flex items-center justify-between pt-3">
                  <p className="text-[11px] text-muted">Page {pendingQueuePage} of {pendingQueuePages} · {pendingQueueTotal} submissions</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={pendingQueueLoading || pendingQueuePage <= 1} onClick={() => void loadPendingQueue(pendingQueuePage - 1)} className="rounded-control border border-border px-3 py-1.5 text-[11px] font-bold text-fg disabled:opacity-40">Previous</button>
                    <button type="button" disabled={pendingQueueLoading || pendingQueuePage >= pendingQueuePages} onClick={() => void loadPendingQueue(pendingQueuePage + 1)} className="rounded-control border border-border px-3 py-1.5 text-[11px] font-bold text-fg disabled:opacity-40">Next</button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="py-5 text-center text-xs text-muted">No payment submissions awaiting verification.</p>
          )}
        </details>
      </Card>

      <Card className="space-y-4 p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-fg">Work Payment Accounts</h2>
            <p className="text-[11px] text-muted">
              {dashboard
                ? `${dashboard.meta.filtered ? `${dashboard.meta.total} filtered of ` : ""}${dashboard.meta.totalWorkOrders} work orders · summary cards cover all work orders`
                : "Loading work accounts…"}
            </p>
          </div>
          <label className="relative w-full lg:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Client, work, project or quotation"
              className="w-full rounded-control border border-border bg-surface py-2 pl-9 pr-3 text-xs text-fg"
            />
          </label>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Payment status filter"
            value={filters.paymentStatus}
            onChange={(event) => updateFilter("paymentStatus", event.target.value as PaymentDashboardStatus | "")}
            className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
          >
            <option value="">All payment statuses</option>
            {PAYMENT_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select
            aria-label="Work status filter"
            value={filters.workStatus}
            onChange={(event) => updateFilter("workStatus", event.target.value)}
            className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
          >
            <option value="">All work statuses</option>
            {WORK_STATUSES.map((status) => <option key={status} value={status}>{workStatusLabel(status)}</option>)}
          </select>
          <select
            aria-label="Client filter"
            value={filters.clientId}
            onChange={(event) => updateFilter("clientId", event.target.value)}
            className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
          >
            <option value="">All clients</option>
            {(dashboard?.clients || []).map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          <select
            aria-label="Sort work payment accounts"
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value)}
            className="rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
          >
            <option value="created-desc">Recently updated</option>
            <option value="contract-desc">Contract value: high to low</option>
            <option value="outstanding-desc">Outstanding: high to low</option>
            <option value="overdue-desc">Overdue: high to low</option>
            <option value="next-due-asc">Next due date</option>
            <option value="client-asc">Client name</option>
          </select>
          <label className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-xs text-fg">
            <input
              type="date"
              aria-label="Activity from date"
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
              className="min-w-0 flex-1 bg-transparent"
            />
            <span className="text-muted">From</span>
          </label>
          <label className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-xs text-fg">
            <input
              type="date"
              aria-label="Activity through date"
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
              className="min-w-0 flex-1 bg-transparent"
            />
            <span className="text-muted">To</span>
          </label>
          <label className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-xs font-medium text-fg">
            <input type="checkbox" checked={filters.overdueOnly} onChange={(event) => updateFilter("overdueOnly", event.target.checked)} className="accent-accent" />
            Overdue only
          </label>
          <label className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-xs font-medium text-fg">
            <input type="checkbox" checked={filters.pendingVerificationOnly} onChange={(event) => updateFilter("pendingVerificationOnly", event.target.checked)} className="accent-accent" />
            Pending verification only
          </label>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading work payment accounts…
          </div>
        ) : dashboard?.items.length ? (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1180px] text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted">
                    <th className="py-2.5 pr-3">Work / Project</th>
                    <th className="py-2.5 pr-3">Client / Quotation</th>
                    <th className="py-2.5 pr-3">Work status</th>
                    <th className="py-2.5 pr-3">Contract / Bill</th>
                    <th className="py-2.5 pr-3">Received / Pending</th>
                    <th className="py-2.5 pr-3">Outstanding / Overdue</th>
                    <th className="py-2.5 pr-3">Payment status</th>
                    <th className="py-2.5 pr-3">Next scheduled</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {dashboard.items.map((row) => (
                    <tr key={row.workId} className="align-top">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-fg">{row.workCode || "Work order"}</p>
                        <p className="max-w-52 truncate font-semibold text-fg">{row.title}</p>
                        {row.projectName && <p className="text-[10px] text-muted">Project: {row.projectName}</p>}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-fg">{row.clientName}</p>
                        <p className="text-[10px] text-muted">{row.quotationNumber || "No linked quotation"}</p>
                      </td>
                      <td className="py-3 pr-3 text-muted">{workStatusLabel(row.workStatus)}</td>
                      <td className="py-3 pr-3 font-num">
                        <p className="font-bold text-fg">{row.contractValuePaise ? formatINR(row.contractValuePaise) : "Missing"}</p>
                        {row.approvedFinalBillValuePaise != null && (
                          <p className={cn("text-[10px]", row.reconciliationRequired ? "text-danger" : "text-muted")}>
                            Bill {formatINR(row.approvedFinalBillValuePaise)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-num">
                        <p className="font-semibold text-success">{formatINR(row.verifiedReceivedPaise)}</p>
                        <p className={cn("text-[10px]", row.hasPendingVerification ? "font-bold text-warning" : "text-muted")}>
                          Pending {formatINR(row.pendingVerificationPaise)}
                        </p>
                      </td>
                      <td className="py-3 pr-3 font-num">
                        <p className="font-semibold text-fg">{formatINR(row.outstandingBalancePaise)}</p>
                        <p className={cn("text-[10px]", row.isOverdue ? "font-bold text-danger" : "text-muted")}>
                          Overdue {formatINR(row.overdueAmountPaise)}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={cn("inline-flex rounded-full px-2 py-1 text-[10px] font-bold", STATUS_STYLES[row.paymentStatus])}>
                          {statusLabel(row.paymentStatus)}
                        </span>
                        {row.reconciliationRequired && <p className="mt-1 text-[10px] text-danger">Review required</p>}
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
                          <div className={cn("h-full rounded-full", paymentProgressColor(row.paymentStatus))} style={{ width: `${row.paymentProgressPercent}%` }} />
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">{row.paymentProgressPercent}% collected</p>
                      </td>
                      <td className="py-3 pr-3 text-muted">
                        {row.nextPaymentDate ? formatDate(row.nextPaymentDate) : "Not scheduled"}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => openDetails(row)} className="rounded bg-surface-2 px-2 py-1.5 font-bold text-fg hover:bg-surface-3">Details</button>
                          <button type="button" onClick={() => openDetails(row, "transactions")} className="rounded bg-surface-2 px-2 py-1.5 font-bold text-fg hover:bg-surface-3">Transactions</button>
                          <button type="button" onClick={() => openDetails(row, "record")} className="rounded bg-accent px-2 py-1.5 font-bold text-accent-fg hover:bg-accent-hover">Record</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 lg:hidden">
              {dashboard.items.map((row) => <MobileAccountCard key={row.workId} row={row} onOpen={openDetails} />)}
            </div>
          </>
        ) : (
          <div className="py-12 text-center">
            <IndianRupee className="mx-auto h-8 w-8 text-muted/40" />
            <p className="mt-2 text-sm font-bold text-fg">No matching work accounts</p>
            <p className="mt-1 text-xs text-muted">Try clearing filters or adjusting the date range.</p>
          </div>
        )}

        {dashboard && dashboard.meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-3">
            <p className="text-xs text-muted">Page {dashboard.meta.page} of {dashboard.meta.totalPages} · {dashboard.meta.total} results</p>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="inline-flex items-center gap-1 rounded-control border border-border px-3 py-1.5 text-xs font-bold text-fg disabled:opacity-40"><ArrowLeft className="h-3 w-3" /> Previous</button>
              <button type="button" disabled={page >= dashboard.meta.totalPages || loading} onClick={() => setPage((value) => value + 1)} className="inline-flex items-center gap-1 rounded-control border border-border px-3 py-1.5 text-xs font-bold text-fg disabled:opacity-40">Next <ArrowRight className="h-3 w-3" /></button>
            </div>
          </div>
        )}
      </Card>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelected(null);
        }}>
          <aside role="dialog" aria-modal="true" aria-label="Work payment details" className="flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-border bg-bg shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Payment account</p>
                <h2 className="mt-1 text-lg font-extrabold text-fg">{selected.workCode} · {selected.title}</h2>
                <p className="text-xs text-muted">{selected.clientName}{selected.projectName ? ` · ${selected.projectName}` : ""}</p>
              </div>
              <button type="button" aria-label="Close payment details" onClick={() => setSelected(null)} className="rounded-control p-2 text-muted hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {detailError && <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">{detailError}</p>}
              {detailLoading ? (
                <div className="flex items-center justify-center py-16 text-xs text-muted"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading financial details…</div>
              ) : ledger ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <DetailMetric label="Contract" value={formatINR(ledger.summary.totalProjectValuePaise)} />
                    <DetailMetric label="Verified" value={formatINR(ledger.summary.verifiedReceivedPaise)} tone="text-success" />
                    <DetailMetric label="Pending verification" value={formatINR(ledger.summary.pendingVerificationPaise)} tone="text-warning" />
                    <DetailMetric label="Outstanding" value={formatINR(ledger.summary.pendingAmountPaise)} tone="text-accent" />
                  </div>

                  {(selected.reconciliationRequired || ledger.summary.reconciliationRequired) && (
                    <div className="rounded-card border border-warning/40 bg-warning-soft p-3 text-xs text-warning">
                      <p className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4" /> Financial reconciliation required</p>
                      <ul className="mt-1 list-disc pl-5">
                        {(selected.reconciliationReasons.length ? selected.reconciliationReasons : ["Review contract and approved bill totals."]).map((reason) => <li key={reason}>{reason}</li>)}
                      </ul>
                    </div>
                  )}

                  <section className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3">
                    <span className="text-xs text-muted">Value source</span>
                    <strong className="mr-auto text-xs text-fg">{ledger.summary.contractValueSource || "Unknown"}</strong>
                    {selected.quotationId && <Link className="inline-flex items-center gap-1 rounded bg-surface-2 px-2 py-1.5 text-[11px] font-bold text-fg" href={`/master-admin/quotations/${selected.quotationId}`}><FileText className="h-3 w-3" /> Quotation</Link>}
                    <Link className="inline-flex items-center gap-1 rounded bg-surface-2 px-2 py-1.5 text-[11px] font-bold text-fg" href={`/master-admin/work/${selected.workId}`}><ExternalLink className="h-3 w-3" /> Linked work</Link>
                  </section>

                  {billResponse?.bill && (
                    <section className="rounded-card border border-border bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-fg">Existing final bill · {billResponse.bill.code}</p>
                          <p className="mt-0.5 text-[11px] text-muted">{billResponse.bill.status} · Approved value {formatINR(billResponse.bill.totals.grandTotalPaise)}</p>
                        </div>
                        <Link className="rounded bg-surface-2 px-2 py-1.5 text-[11px] font-bold text-fg" href={`/master-admin/work/${selected.workId}`}>View</Link>
                      </div>
                    </section>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setMilestoneFormOpen((value) => !value); setRecordFormOpen(false); }} className="inline-flex items-center gap-1 rounded-control border border-border px-3 py-2 text-xs font-bold text-fg"><Plus className="h-3.5 w-3.5" /> Add milestone</button>
                    <button type="button" onClick={() => { setRecordFormOpen((value) => !value); setMilestoneFormOpen(false); }} className="inline-flex items-center gap-1 rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg"><IndianRupee className="h-3.5 w-3.5" /> Record payment</button>
                    <span className="self-center text-[11px] text-muted">No emails are sent by dashboard payment actions.</span>
                  </div>

                  {milestoneFormOpen && (
                    <form onSubmit={handleCreateMilestone} className="space-y-3 rounded-card border border-border bg-surface p-4">
                      <h3 className="text-sm font-bold text-fg">Add scheduled payment</h3>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input required value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} placeholder="Milestone name" className="rounded-control border border-border bg-bg px-3 py-2 text-xs text-fg" />
                        <input required type="number" min="0.01" step="0.01" value={milestoneAmount} onChange={(event) => setMilestoneAmount(event.target.value)} placeholder="Amount (INR)" className="rounded-control border border-border bg-bg px-3 py-2 text-xs text-fg" />
                        <input type="date" value={milestoneDueDate} onChange={(event) => setMilestoneDueDate(event.target.value)} className="rounded-control border border-border bg-bg px-3 py-2 text-xs text-fg" />
                      </div>
                      <div className="flex gap-2">
                        <button disabled={saving} className="rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg disabled:opacity-50">{saving ? "Saving…" : "Save milestone"}</button>
                        <button type="button" onClick={() => setMilestoneFormOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">Cancel</button>
                      </div>
                    </form>
                  )}

                  {recordFormOpen && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-3 sm:p-6" role="presentation" onMouseDown={(event) => {
                      if (event.target === event.currentTarget && !saving) setRecordFormOpen(false);
                    }}>
                      <form onSubmit={handleRecordPayment} role="dialog" aria-modal="true" aria-labelledby="record-payment-title" className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-card border border-border bg-bg p-4 shadow-2xl sm:p-6">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 id="record-payment-title" className="text-base font-extrabold text-fg">Record payment transaction</h3>
                            <p className="mt-1 text-[11px] text-muted">Append-only transaction; verified totals update only after verification.</p>
                          </div>
                          <button type="button" aria-label="Close payment form" disabled={saving} onClick={() => setRecordFormOpen(false)} className="rounded-control p-2 text-muted hover:bg-surface-2"><X className="h-4 w-4" /></button>
                        </div>
                        <label className="block space-y-1 text-[11px] font-semibold text-muted">
                          Client / work order
                          <select value={selected.workId} onChange={(event) => {
                            const nextWork = recordableWorkAccounts.find((item) => item.workId === event.target.value);
                            if (nextWork) void loadDetails(nextWork);
                          }} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg">
                            {[...new Map([...recordableWorkAccounts, selected].map((item) => [item.workId, item])).values()].map((item) => (
                              <option key={item.workId} value={item.workId}>{item.clientName} · {item.workCode || "Work"} · {item.title}</option>
                            ))}
                          </select>
                        </label>
                        {detailError && <p role="alert" className="rounded-card bg-danger-soft px-3 py-2 text-xs text-danger">{detailError}</p>}
                        <div className="grid grid-cols-3 gap-2">
                          <DetailMetric label="Contract value" value={formatINR(ledger.summary.totalProjectValuePaise)} />
                          <DetailMetric label="Verified received" value={formatINR(ledger.summary.verifiedReceivedPaise)} tone="text-success" />
                          <DetailMetric label="Outstanding" value={formatINR(ledger.summary.pendingAmountPaise)} tone="text-accent" />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Payment type
                            <select value={paymentType} onChange={(event) => setPaymentType(event.target.value as typeof paymentType)} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg">
                              <option value="ADVANCE">Advance</option><option value="PARTIAL">Partial</option><option value="FINAL">Final</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Milestone allocation
                            <select value={milestoneId} onChange={(event) => setMilestoneId(event.target.value)} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg">
                              <option value="__unscheduled__">Unscheduled payment (no due date)</option>
                              {ledger.milestones.map((item) => <option key={item.id} value={item.id}>{item.paymentMilestone} · {item.code} · {formatINR(item.amountDuePaise - item.amountReceivedPaise)}</option>)}
                            </select>
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Payment amount (INR)
                            <input required type="number" min="0.01" max={(currentAvailablePaise / 100).toFixed(2)} step="0.01" value={amountRupees} onChange={(event) => setAmountRupees(event.target.value)} placeholder={`Up to ${formatINR(currentAvailablePaise)}`} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Payment date
                            <input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Payment method
                            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg">
                              {["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "CARD", "GATEWAY", "OTHER"].map((method) => <option key={method} value={method}>{method === "GATEWAY" ? "Payment Gateway" : method.replaceAll("_", " ")}</option>)}
                            </select>
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted">
                            Transaction reference
                            <input value={referenceId} onChange={(event) => setReferenceId(event.target.value)} maxLength={200} placeholder="UPI reference / cheque number / UTR" className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted sm:col-span-2">
                            Payment proof (image or PDF)
                            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf" onChange={(event) => { setProofFile(event.target.files?.[0] || null); setProofAssetId(""); }} className="block w-full text-xs text-fg file:mr-3 file:rounded-control file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-xs file:font-bold" />
                            {proofFile && <span className="block text-[10px] text-muted">{proofFile.name} · {(proofFile.size / 1024 / 1024).toFixed(2)} MB</span>}
                          </label>
                          <label className="space-y-1 text-[11px] font-semibold text-muted sm:col-span-2">
                            Remarks (optional)
                            <textarea value={paymentRemarks} onChange={(event) => setPaymentRemarks(event.target.value)} maxLength={2000} rows={2} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg" />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-card border border-border bg-surface p-3 text-xs">
                          <p><span className="text-muted">Before · verified</span><strong className="ml-1 font-num text-success">{formatINR(ledger.summary.verifiedReceivedPaise)}</strong></p>
                          <p><span className="text-muted">After · verified</span><strong className="ml-1 font-num text-success">{formatINR(ledger.summary.verifiedReceivedPaise + (verifyNow ? enteredAmountPaise : 0))}</strong></p>
                          <p><span className="text-muted">Before · outstanding</span><strong className="ml-1 font-num text-fg">{formatINR(ledger.summary.pendingAmountPaise)}</strong></p>
                          <p><span className="text-muted">After verification</span><strong className="ml-1 font-num text-fg">{formatINR(Math.max(0, ledger.summary.pendingAmountPaise - enteredAmountPaise))}</strong></p>
                          {!verifyNow && <p className="col-span-2 text-[10px] text-warning">This amount remains pending and is excluded from verified collections until approved.</p>}
                        </div>
                        <label className="flex items-center gap-2 text-xs text-fg">
                          <input type="checkbox" checked={verifyNow} onChange={(event) => setVerifyNow(event.target.checked)} className="accent-accent" />
                          Verify immediately (otherwise add to review queue)
                        </label>
                        <div className="flex justify-end gap-2">
                          <button type="button" disabled={saving} onClick={() => setRecordFormOpen(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">Cancel</button>
                          <button disabled={saving || detailLoading || !amountRupees || enteredAmountPaise <= 0 || enteredAmountPaise > currentAvailablePaise} className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg disabled:opacity-50">
                            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <IndianRupee className="h-3.5 w-3.5" />}
                            {saving ? "Saving…" : verifyNow ? "Record & verify" : "Submit for verification"}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-fg">Scheduled payments &amp; transactions</h3>
                      <span className="text-[11px] text-muted">{ledger.milestones.length} milestones</span>
                    </div>
                    {ledger.milestones.length ? ledger.milestones.map((item) => (
                      <article key={item.id} className="rounded-card border border-border bg-surface p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-fg">{item.paymentMilestone}</p>
                            <p className="mt-0.5 text-[11px] text-muted">{item.code} · Due {item.dueDate ? formatDate(item.dueDate) : "not scheduled"}</p>
                          </div>
                          <div className="text-right font-num text-xs">
                            <p className="font-bold text-fg">{formatINR(item.amountDuePaise)} due</p>
                            <p className="text-success">{formatINR(item.amountReceivedPaise)} verified</p>
                            <p className="text-muted">{formatINR(Math.max(0, item.amountDuePaise - item.amountReceivedPaise))} remaining</p>
                          </div>
                        </div>
                        <div className="mt-3 space-y-2 border-t border-border pt-2">
                          {(item.transactions || []).length ? item.transactions?.map((transaction) => {
                            const reversedAmount = (item.transactions || [])
                              .filter((entry) => entry.entryType === "REVERSAL" && entry.reversalOfTransactionId === transaction.id && entry.verificationStatus === "VERIFIED")
                              .reduce((sum, entry) => sum + entry.amountPaise, 0);
                            const reversiblePaise = Math.max(0, transaction.amountPaise - reversedAmount);
                            return (
                              <div key={transaction.id} className="rounded border border-border/70 p-2 text-[11px]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-fg">
                                      {transaction.entryType === "REVERSAL" ? "Reversal" : `${transaction.paymentType || "PARTIAL"} · ${transaction.paymentMethod.replaceAll("_", " ")}`} · {formatINR(transaction.amountPaise)}
                                      <span className={cn("ml-2 rounded-full px-1.5 py-0.5 text-[9px] font-bold", transaction.verificationStatus === "VERIFIED" ? "bg-success-soft text-success" : transaction.verificationStatus === "REJECTED" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>{transaction.verificationStatus.replaceAll("_", " ")}</span>
                                    </p>
                                    <p className="text-[10px] text-muted">Transaction {transaction.id} · {formatDateTime(transaction.paymentDate)} · Ref {transaction.referenceId || "—"} · Recorded by {transaction.recordedByName || "—"}{transaction.verifiedByName ? ` · Reviewed by ${transaction.verifiedByName} ${transaction.verifiedAt ? `at ${formatDateTime(transaction.verifiedAt)}` : ""}` : ""}</p>
                                    {transaction.rejectionReason && <p className="text-[10px] text-danger">Reason: {transaction.rejectionReason}</p>}
                                    {transaction.notes && <p className="text-[10px] text-muted">Remarks: {transaction.notes}</p>}
                                    {transaction.proofAssetId && (
                                      <button type="button" onClick={() => void openProof(transaction.proofAssetId!, transaction.proofName || "Payment proof")} className="mt-1 font-bold text-accent underline">
                                        Proof: {transaction.proofName || "View / download"}
                                      </button>
                                    )}
                                    {proofPreview && (
                                      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-3 sm:p-6" role="presentation" onMouseDown={(event) => {
                                        if (event.target === event.currentTarget) setProofPreview(null);
                                      }}>
                                        <section role="dialog" aria-modal="true" aria-label="Payment proof preview" className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-card border border-border bg-bg shadow-2xl">
                                          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                                            <p className="truncate text-sm font-bold text-fg">{proofPreview.name}</p>
                                            <div className="flex shrink-0 gap-2">
                                              <a href={proofPreview.url} download={proofPreview.name} className="rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg">Download</a>
                                              <button type="button" onClick={() => setProofPreview(null)} aria-label="Close proof preview" className="rounded-control border border-border p-2 text-muted"><X className="h-4 w-4" /></button>
                                            </div>
                                          </header>
                                          <iframe title={proofPreview.name} src={proofPreview.url} className="h-[75vh] w-full bg-white" />
                                        </section>
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex gap-2">
                                    {transaction.entryType !== "REVERSAL" && transaction.verificationStatus === "PENDING_VERIFICATION" && (
                                      <button type="button" disabled={saving} onClick={() => void handleVerify(item.id, transaction.id)} className="inline-flex items-center gap-1 rounded bg-success-soft px-2 py-1.5 font-bold text-success disabled:opacity-50"><ShieldCheck className="h-3 w-3" /> Verify</button>
                                    )}
                                    {transaction.entryType !== "REVERSAL" && transaction.verificationStatus === "VERIFIED" && reversiblePaise > 0 && (
                                      <button type="button" disabled={saving} onClick={() => { setReversing({ paymentId: item.id, transactionId: transaction.id, amountPaise: reversiblePaise }); setReversalReason(""); }} className="rounded bg-danger-soft px-2 py-1.5 font-bold text-danger disabled:opacity-50">Reverse</button>
                                    )}
                                  </div>
                                </div>
                                {reversing?.paymentId === item.id && reversing.transactionId === transaction.id && (
                                  <form className="mt-2 flex flex-col gap-2 rounded bg-bg p-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void handleReverse(); }}>
                                    <p className="self-center text-[10px] text-muted">Reverse remaining {formatINR(reversing.amountPaise)}</p>
                                    <input required minLength={3} maxLength={1000} value={reversalReason} onChange={(event) => setReversalReason(event.target.value)} placeholder="Required correction reason" className="min-w-0 flex-1 rounded-control border border-border bg-surface px-2 py-1.5 text-[11px] text-fg" />
                                    <button type="submit" disabled={saving || reversalReason.trim().length < 3} className="rounded-control bg-danger px-3 py-1.5 font-bold text-white disabled:opacity-50">Confirm reversal</button>
                                    <button type="button" disabled={saving} onClick={() => setReversing(null)} className="rounded-control border border-border px-3 py-1.5 font-bold text-fg">Cancel</button>
                                  </form>
                                )}
                              </div>
                            );
                          }) : <p className="text-[11px] text-muted">No transactions recorded.</p>}
                        </div>
                        {item.auditHistory?.length ? (
                          <details className="mt-3 border-t border-border pt-2">
                            <summary className="cursor-pointer text-[11px] font-bold text-muted">Financial audit history</summary>
                            <ul className="mt-2 space-y-1">
                              {item.auditHistory.map((entry, index) => <li key={entry.id || `${entry.action}-${index}`} className="text-[10px] text-muted">{entry.action} · {entry.actorName || "System"} · {entry.at ? formatDateTime(entry.at) : "—"}{entry.note ? ` · ${entry.note}` : ""}</li>)}
                            </ul>
                          </details>
                        ) : null}
                      </article>
                    )) : (
                      <div className="rounded-card border border-dashed border-border px-4 py-7 text-center text-xs text-muted">
                        No payment milestones. Add one to schedule payments against the approved contract.
                      </div>
                    )}
                    {ledger.summary.unscheduledRemainingPaise != null && ledger.summary.unscheduledRemainingPaise > 0 && (
                      <p className="rounded-card bg-surface-2 px-3 py-2 text-[11px] text-muted">
                        Unscheduled outstanding balance: <strong className="font-num text-fg">{formatINR(ledger.summary.unscheduledRemainingPaise)}</strong>
                      </p>
                    )}
                  </section>
                </>
              ) : (
                <div className="rounded-card border border-dashed border-border p-8 text-center text-xs text-muted">Payment detail is not available.</div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-border px-5 py-3">
              <span className="inline-flex items-center gap-1.5 text-[10px] text-muted"><CheckCircle2 className="h-3 w-3" /> Financial access is Master Admin only</span>
              <button type="button" onClick={() => void refreshSelected()} disabled={detailLoading || saving} className="inline-flex items-center gap-1.5 rounded-control border border-border px-3 py-2 text-xs font-bold text-fg disabled:opacity-50"><RefreshCw className="h-3 w-3" /> Refresh details</button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function DetailMetric({ label, value, tone = "text-fg" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <p className="text-[10px] font-semibold text-muted">{label}</p>
      <p className={cn("mt-1 truncate font-num text-sm font-extrabold", tone)}>{value}</p>
    </div>
  );
}

function MobileAccountCard({
  row,
  onOpen,
}: {
  row: PaymentDashboardAccount;
  onOpen: (work: PaymentDashboardAccount, action?: "details" | "record" | "transactions") => void;
}) {
  return (
    <article className="rounded-card border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold text-muted">{row.workCode || "Work order"} · {workStatusLabel(row.workStatus)}</p>
          <h3 className="mt-0.5 truncate text-sm font-extrabold text-fg">{row.title}</h3>
          <p className="text-xs text-muted">{row.clientName}{row.projectName ? ` · ${row.projectName}` : ""}</p>
          {row.quotationNumber && <p className="text-[10px] text-muted">{row.quotationNumber}</p>}
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-1 text-[9px] font-bold", STATUS_STYLES[row.paymentStatus])}>{statusLabel(row.paymentStatus)}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <p><span className="text-muted">Contract</span><strong className="ml-1 font-num text-fg">{formatINR(row.contractValuePaise)}</strong></p>
        <p><span className="text-muted">Received</span><strong className="ml-1 font-num text-success">{formatINR(row.verifiedReceivedPaise)}</strong></p>
        <p><span className="text-muted">Pending</span><strong className="ml-1 font-num text-warning">{formatINR(row.pendingVerificationPaise)}</strong></p>
        <p><span className="text-muted">Outstanding</span><strong className="ml-1 font-num text-fg">{formatINR(row.outstandingBalancePaise)}</strong></p>
        <p><span className="text-muted">Overdue</span><strong className="ml-1 font-num text-danger">{formatINR(row.overdueAmountPaise)}</strong></p>
        <p><span className="text-muted">Next due</span><strong className="ml-1 text-fg">{row.nextPaymentDate ? formatDate(row.nextPaymentDate) : "—"}</strong></p>
        {row.approvedFinalBillValuePaise != null && <p className="col-span-2"><span className="text-muted">Approved final bill</span><strong className="ml-1 font-num text-fg">{formatINR(row.approvedFinalBillValuePaise)}</strong></p>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", paymentProgressColor(row.paymentStatus))} style={{ width: `${row.paymentProgressPercent}%` }} />
      </div>
      {row.reconciliationRequired && <p className="mt-2 flex items-center gap-1 text-[10px] font-semibold text-danger"><AlertTriangle className="h-3 w-3" /> Reconciliation required</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => onOpen(row)} className="flex-1 rounded-control border border-border px-3 py-2 text-xs font-bold text-fg">Details / Transactions</button>
        <button type="button" onClick={() => onOpen(row, "record")} className="rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg">Record</button>
      </div>
    </article>
  );
}

export default function MasterAdminPaymentsPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading payments…</div>}>
      <MasterAdminPaymentsPageContent />
    </Suspense>
  );
}
