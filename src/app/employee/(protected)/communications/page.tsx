"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, IndianRupee, Loader2, Mail, MessageSquare, RefreshCw } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { PushNotificationCard } from "@/components/notifications/PushNotificationCard";
import { getCommunicationStatus, listEmailJobs } from "@/lib/api/communications";
import { listPayments, requestPaymentReminder } from "@/lib/api/payments";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type { CommunicationStatus, EmailJobRecord, PaymentRecordItem } from "@/lib/types";

export default function EmployeeCommunicationsPage() {
  const [status, setStatus] = useState<CommunicationStatus | null>(null);
  const [emails, setEmails] = useState<EmailJobRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [sRes, eRes, pRes] = await Promise.all([
        getCommunicationStatus(),
        listEmailJobs({ limit: 30 }),
        listPayments({ limit: 30 }),
      ]);
      setStatus(sRes);
      setEmails(eRes.items);
      setPayments(pRes.items);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load communication logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  useLiveSync(["communications", "payments", "quotations", "works", "leads"], () => {
    void loadAll();
  });

  async function handleReminderRequest(paymentId: string) {
    setBusyId(paymentId);
    setError("");
    setNotice("");
    try {
      const res = await requestPaymentReminder(paymentId);
      setNotice(
        res.approvalRequired
          ? `Payment reminder request queued for Master Admin approval (${res.payment.code}).`
          : `Payment reminder sent (${res.payment.code}).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request payment reminder.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-fg sm:text-2xl">Client Emails, Payments &amp; Alerts</h1>
          <p className="mt-1 text-sm text-muted">
            View email history for your assigned Leads and Work Orders, track linked payments, and manage push alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/employee/chat"
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <MessageSquare className="h-3.5 w-3.5 text-accent" /> Open Team Chat
          </Link>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      <PushNotificationCard />

      {status && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-medium text-fg">
            <Bell className="h-3.5 w-3.5 text-accent" />
            Firebase Project: <strong>{status.firebaseProjectId}</strong>
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium",
              status.emailConfigured ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            SMTP Email: {status.emailConfigured ? "SMTP Ready" : "SMTP Not Configured"}
          </span>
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-fg">
              <Mail className="h-4 w-4 text-accent" /> Assigned Client Email Logs
            </h2>
            <span className="text-xs text-muted">{emails.length} records</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading emails…
            </div>
          ) : emails.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted">
              No client emails recorded yet for your assigned Leads or Work Orders.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {emails.map((item) => (
                <div key={item.id} className="rounded-control border border-border bg-surface-2/40 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-fg">{item.subject}</p>
                      <p className="text-[11px] text-muted">
                        To: {item.recipientEmail} {item.relatedCode ? `· ${item.relatedCode}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-fg border border-border">
                      {item.approvalRequired ? "PENDING APPROVAL" : item.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[10px] text-muted">
                    {item.templateKey} · {formatDateTime(item.processedAt || item.createdAt)}
                  </p>
                  {item.lastError && <p className="mt-1 text-[11px] text-danger">{item.lastError}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-fg">
              <IndianRupee className="h-4 w-4 text-accent" /> Linked Payment Milestones
            </h2>
            <span className="text-xs text-muted">{payments.length} milestones</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading payment milestones…
            </div>
          ) : payments.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted">
              No payment milestones linked to your Leads or Work Orders yet.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
              {payments.map((pmt) => (
                <div key={pmt.id} className="rounded-control border border-border bg-surface-2/40 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-fg">
                        {pmt.code} · {pmt.clientName}
                      </p>
                      <p className="text-[11px] text-muted">{pmt.paymentMilestone}</p>
                    </div>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-fg border border-border">
                      {pmt.status}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-num text-[11px] text-fg">
                      Due ₹{(pmt.amountDuePaise / 100).toLocaleString("en-IN")} · Paid ₹{(pmt.amountReceivedPaise / 100).toLocaleString("en-IN")}
                      {pmt.dueDate ? ` · Due ${formatDate(pmt.dueDate)}` : ""}
                    </p>
                    {pmt.status !== "PAID" && pmt.status !== "CANCELLED" && (
                      <button
                        type="button"
                        disabled={busyId === pmt.id}
                        onClick={() => void handleReminderRequest(pmt.id)}
                        className="inline-flex items-center gap-1 rounded bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent"
                      >
                        <Mail className="h-3 w-3" /> Request Reminder
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
