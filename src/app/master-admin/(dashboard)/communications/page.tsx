"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import {
  addEmailSuppression,
  approveEmailJob,
  cancelEmailJob,
  getAdminCommunicationSettings,
  listEmailJobs,
  listEmailSuppressions,
  listEmailTemplates,
  previewEmailTemplate,
  removeEmailSuppression,
  resetEmailTemplate,
  retryEmailJob,
  sendTestEmail,
  triggerScheduledCommunications,
  updateCommunicationSettings,
  updateEmailTemplate,
} from "@/lib/api/communications";
import { formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
import { cn } from "@/lib/utils";
import type {
  CommunicationSettingsData,
  EmailJobRecord,
  EmailTemplateRecord,
} from "@/lib/types";

type CommTab = "queue" | "templates" | "settings";

const STATUS_BADGE: Record<string, string> = {
  SENT: "bg-success-soft text-success",
  QUEUED: "bg-warning-soft text-warning",
  PROCESSING: "bg-surface-2 text-fg",
  FAILED: "bg-danger-soft text-danger",
  CANCELLED: "bg-surface-2 text-muted",
  SUPPRESSED: "bg-surface-2 text-muted",
};

export default function MasterAdminCommunicationsPage() {
  const [tab, setTab] = useState<CommTab>("queue");
  const [settingsData, setSettingsData] = useState<CommunicationSettingsData | null>(null);
  const [jobs, setJobs] = useState<EmailJobRecord[]>([]);
  const [jobSummary, setJobSummary] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [selectedTplKey, setSelectedTplKey] = useState("");
  const [tplDraft, setTplDraft] = useState<Partial<EmailTemplateRecord>>({});
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");
  const [suppressions, setSuppressions] = useState<
    Array<{ email: string; reason: string; source: string; updatedAt: string }>
  >([]);
  const [newSuppressEmail, setNewSuppressEmail] = useState("");
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testTemplateKey, setTestTemplateKey] = useState("QUOTATION_READY");

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [sRes, jRes, tRes, supRes] = await Promise.all([
        getAdminCommunicationSettings(),
        listEmailJobs({ status: statusFilter, search: search.trim() || undefined, limit: 40 }),
        listEmailTemplates(),
        listEmailSuppressions(),
      ]);
      setSettingsData(sRes);
      setJobs(jRes.items);
      setJobSummary(jRes.meta.summary || {});
      setTemplates(tRes);
      setSuppressions(supRes);
      if (tRes.length > 0) {
        setSelectedTplKey((prev) => {
          const nextKey = prev || tRes[0].key;
          const found = tRes.find((t) => t.key === nextKey);
          if (found) {
            setTplDraft({
              name: found.name,
              subject: found.subject,
              htmlBody: found.htmlBody,
              textBody: found.textBody,
              active: found.active,
            });
          }
          return nextKey;
        });
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load communications workspace.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  useLiveSync(["communications", "settings", "payments", "quotations", "works"], () => {
    void loadAll();
  });

  async function handleRunScheduled() {
    setBusyId("cron");
    setError("");
    setFeedback("");
    try {
      const res = await triggerScheduledCommunications();
      setFeedback(
        `Scan complete (${res.scanned.queued} queued). Processed ${res.processedCount} due job(s).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run scheduled jobs.");
    } finally {
      setBusyId("");
    }
  }

  async function handleJobAction(id: string, action: "approve" | "cancel" | "retry") {
    setBusyId(id);
    setError("");
    setFeedback("");
    try {
      if (action === "approve") await approveEmailJob(id);
      else if (action === "cancel") await cancelEmailJob(id);
      else await retryEmailJob(id);
      setFeedback(`Email job ${action}d.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} email job.`);
    } finally {
      setBusyId("");
    }
  }

  async function handleSaveTemplate(event: FormEvent) {
    event.preventDefault();
    if (!selectedTplKey) return;
    setBusyId("save-tpl");
    setError("");
    setFeedback("");
    try {
      const updated = await updateEmailTemplate(selectedTplKey, tplDraft);
      setTemplates((prev) => prev.map((t) => (t.key === updated.key ? updated : t)));
      setFeedback(`Saved ${updated.key} (v${updated.version}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save email template.");
    } finally {
      setBusyId("");
    }
  }

  async function handlePreviewTemplate() {
    if (!selectedTplKey) return;
    setBusyId("preview-tpl");
    setError("");
    try {
      await updateEmailTemplate(selectedTplKey, tplDraft);
      const rendered = await previewEmailTemplate(selectedTplKey);
      setPreviewSubject(rendered.subject);
      setPreviewHtml(rendered.htmlBody);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not preview template.");
    } finally {
      setBusyId("");
    }
  }

  async function handleResetTemplate() {
    if (!selectedTplKey) return;
    setBusyId("reset-tpl");
    setError("");
    try {
      const restored = await resetEmailTemplate(selectedTplKey);
      setTemplates((prev) => prev.map((t) => (t.key === restored.key ? restored : t)));
      setFeedback(`Restored default content for ${restored.key}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset template.");
    } finally {
      setBusyId("");
    }
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settingsData) return;
    setBusyId("save-settings");
    setError("");
    setFeedback("");
    try {
      const res = await updateCommunicationSettings(settingsData.config);
      setSettingsData((prev) => (prev ? { ...prev, config: res.config } : prev));
      setFeedback("Communication automation settings updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update settings.");
    } finally {
      setBusyId("");
    }
  }

  async function handleTestEmail(event: FormEvent) {
    event.preventDefault();
    if (!testEmailTo.trim()) return;
    setBusyId("test-email");
    setError("");
    setFeedback("");
    try {
      const job = await sendTestEmail({
        recipientEmail: testEmailTo.trim(),
        templateKey: testTemplateKey,
      });
      setFeedback(`Test email sent (${job.provider || "email"}: ${job.providerMessageId || "OK"}).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test email failed.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-fg sm:text-2xl">Communication &amp; Email Automation Center</h1>
          <p className="mt-1 text-sm text-muted">
            Manage transactional emails, approval queue, automated reminders, 12 CRM templates, and FCM/Email readiness.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyId === "cron"}
            onClick={() => void handleRunScheduled()}
            className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            {busyId === "cron" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Due Reminders &amp; Queue
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {settingsData && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <p className="label-caps text-[10px]">SMTP Delivery</p>
            <div className="mt-1.5 flex items-center gap-2">
              {settingsData.email.configured ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-warning" />
              )}
              <span className="text-sm font-bold text-fg">
                {settingsData.email.configured
                  ? `SMTP Active (${settingsData.email.smtpHost}:${settingsData.email.smtpPort})`
                  : "SMTP Not Configured"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted truncate">
              {settingsData.email.senderEmail || "Missing EMAIL_FROM_ADDRESS"}
            </p>
          </Card>

          <Card className="p-4">
            <p className="label-caps text-[10px]">Firebase / FCM</p>
            <div className="mt-1.5 flex items-center gap-2">
              {settingsData.firebase.configured ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-warning" />
              )}
              <span className="text-sm font-bold text-fg">
                {settingsData.firebase.configured ? "Admin SDK Ready" : "Pending Credentials"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted">Project: {settingsData.firebase.projectId}</p>
          </Card>

          <Card className="p-4">
            <p className="label-caps text-[10px]">Sent / Queued</p>
            <p className="mt-1 font-num text-xl font-extrabold text-fg">
              {jobSummary.SENT || 0} <span className="text-xs font-semibold text-muted">sent · {jobSummary.QUEUED || 0} queued</span>
            </p>
          </Card>

          <Card className="p-4">
            <p className="label-caps text-[10px]">Failed / Suppressed</p>
            <p className="mt-1 font-num text-xl font-extrabold text-danger">
              {jobSummary.FAILED || 0} <span className="text-xs font-semibold text-muted">failed · {jobSummary.SUPPRESSED || 0} suppressed</span>
            </p>
          </Card>
        </div>
      )}

      {feedback && (
        <p role="status" className="rounded-card border border-success/30 bg-success-soft px-4 py-2.5 text-xs font-medium text-success">
          {feedback}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            { id: "queue", label: "Email Queue & History", icon: Mail },
            { id: "templates", label: `Templates (${templates.length})`, icon: Eye },
            { id: "settings", label: "Automation & Suppressions", icon: Settings2 },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-control px-3.5 py-2 text-xs font-bold transition-colors",
              tab === item.id
                ? "bg-accent text-accent-fg"
                : "border border-border bg-surface text-fg hover:bg-surface-2"
            )}
          >
            <item.icon className="h-3.5 w-3.5" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "queue" && (
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {["All", "QUEUED", "SENT", "FAILED", "CANCELLED", "SUPPRESSED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    statusFilter === st ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg"
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search recipient, subject, code…"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg sm:w-64"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading email jobs…
            </div>
          ) : jobs.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted">No email jobs match this filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase text-muted">
                    <th className="py-2.5 pr-3">Template / Code</th>
                    <th className="py-2.5 pr-3">Recipient</th>
                    <th className="py-2.5 pr-3">Subject</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Timestamp</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-fg">{job.templateKey}</p>
                        <p className="text-[11px] text-muted">{job.relatedCode || job.category}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-fg">{job.recipientName || "—"}</p>
                        <p className="text-[11px] text-muted">{job.recipientEmail}</p>
                      </td>
                      <td className="py-3 pr-3 max-w-xs">
                        <p className="truncate font-medium text-fg">{job.subject}</p>
                        {job.lastError && <p className="truncate text-[11px] text-danger">{job.lastError}</p>}
                        {job.suppressionReason && (
                          <p className="truncate text-[11px] text-muted">Suppressed: {job.suppressionReason}</p>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold", STATUS_BADGE[job.status] || "bg-surface-2")}>
                          {job.approvalRequired
                            ? "NEEDS APPROVAL"
                            : job.status === "SENT" && job.deliveryEvent === "SMTP_ACCEPTED"
                              ? "ACCEPTED BY SMTP"
                              : job.status}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap text-muted">
                        {formatDateTime(job.processedAt || job.createdAt)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                        {job.approvalRequired && job.status === "QUEUED" && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void handleJobAction(job.id, "approve")}
                            className="inline-flex items-center gap-1 rounded bg-success-soft px-2 py-1 text-[11px] font-bold text-success"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Approve &amp; Send
                          </button>
                        )}
                        {job.status === "FAILED" && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void handleJobAction(job.id, "retry")}
                            className="inline-flex items-center gap-1 rounded bg-surface-2 px-2 py-1 text-[11px] font-bold text-fg"
                          >
                            <RotateCcw className="h-3 w-3" /> Retry
                          </button>
                        )}
                        {["QUEUED", "FAILED"].includes(job.status) && (
                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void handleJobAction(job.id, "cancel")}
                            className="inline-flex items-center gap-1 rounded bg-danger-soft px-2 py-1 text-[11px] font-bold text-danger"
                          >
                            <XCircle className="h-3 w-3" /> Cancel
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
      )}

      {tab === "templates" && (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <Card padded={false} className="overflow-hidden">
            <div className="border-b border-border px-4 py-3 text-xs font-bold uppercase text-muted">
              12 CRM Templates
            </div>
            <ul className="divide-y divide-border/70">
              {templates.map((tpl) => (
                <li key={tpl.key}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTplKey(tpl.key);
                      setTplDraft({
                        name: tpl.name,
                        subject: tpl.subject,
                        htmlBody: tpl.htmlBody,
                        textBody: tpl.textBody,
                        active: tpl.active,
                      });
                      setPreviewHtml("");
                      setPreviewSubject("");
                    }}
                    className={cn(
                      "w-full px-4 py-2.5 text-left text-xs transition-colors",
                      selectedTplKey === tpl.key ? "bg-accent-soft/40 font-bold text-fg" : "hover:bg-surface-2 text-muted"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{tpl.name}</span>
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", tpl.active ? "bg-success" : "bg-neutral-400")} />
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">{tpl.category} · v{tpl.version}</p>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-4">
            {selectedTplKey && (
              <form onSubmit={handleSaveTemplate} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-fg">{selectedTplKey}</h2>
                    <p className="text-[11px] text-muted">
                      Variables:{" "}
                      {(templates.find((t) => t.key === selectedTplKey)?.allowedVariables || [])
                        .map((v) => `{{${v}}}`)
                        .join(", ")}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-fg">
                    <input
                      type="checkbox"
                      checked={Boolean(tplDraft.active)}
                      onChange={(e) => setTplDraft((p) => ({ ...p, active: e.target.checked }))}
                      className="h-4 w-4 accent-accent"
                    />
                    Active
                  </label>
                </div>

                <label className="block text-xs font-semibold text-muted">
                  Subject
                  <input
                    type="text"
                    value={tplDraft.subject || ""}
                    onChange={(e) => setTplDraft((p) => ({ ...p, subject: e.target.value }))}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  />
                </label>

                <label className="block text-xs font-semibold text-muted">
                  HTML Body
                  <textarea
                    rows={8}
                    value={tplDraft.htmlBody || ""}
                    onChange={(e) => setTplDraft((p) => ({ ...p, htmlBody: e.target.value }))}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 font-mono text-xs text-fg"
                  />
                </label>

                <label className="block text-xs font-semibold text-muted">
                  Plain Text Fallback
                  <textarea
                    rows={4}
                    value={tplDraft.textBody || ""}
                    onChange={(e) => setTplDraft((p) => ({ ...p, textBody: e.target.value }))}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 font-mono text-xs text-fg"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busyId === "save-tpl"}
                    className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover"
                  >
                    Save Template
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePreviewTemplate()}
                    className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
                  >
                    <Eye className="h-3.5 w-3.5" /> Save &amp; Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetTemplate()}
                    className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-muted hover:text-fg"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore Default
                  </button>
                </div>

                {previewHtml && (
                  <div className="mt-4 rounded-control border border-border bg-surface-2/40 p-3 space-y-2">
                    <p className="text-xs font-bold text-fg">Preview Subject: {previewSubject}</p>
                    <iframe
                      title="Email Template Preview"
                      sandbox=""
                      srcDoc={previewHtml}
                      className="h-80 w-full rounded border border-border bg-white"
                    />
                  </div>
                )}
              </form>
            )}
          </Card>
        </div>
      )}

      {tab === "settings" && settingsData && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="text-sm font-extrabold text-fg">Automation &amp; Sender Settings</h2>
            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted">
                  Sender Name
                  <input
                    type="text"
                    value={settingsData.config.senderName}
                    onChange={(e) =>
                      setSettingsData((prev) =>
                        prev ? { ...prev, config: { ...prev.config, senderName: e.target.value } } : prev
                      )
                    }
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  />
                </label>
                <label className="text-xs font-semibold text-muted">
                  Sender Email
                  <input
                    type="email"
                    value={settingsData.config.senderEmail}
                    onChange={(e) =>
                      setSettingsData((prev) =>
                        prev ? { ...prev, config: { ...prev.config, senderEmail: e.target.value } } : prev
                      )
                    }
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted">
                  Reply-To Email
                  <input
                    type="email"
                    value={settingsData.config.replyToEmail}
                    onChange={(e) =>
                      setSettingsData((prev) =>
                        prev ? { ...prev, config: { ...prev.config, replyToEmail: e.target.value } } : prev
                      )
                    }
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  />
                </label>
                <label className="text-xs font-semibold text-muted">
                  Delivery Transport
                  <input
                    type="text"
                    readOnly
                    value={`Nodemailer SMTP (${settingsData.email.smtpSecure ? "TLS Port 465" : `STARTTLS Port ${settingsData.email.smtpPort}`})`}
                    className="mt-1 w-full rounded-control border border-border bg-surface-2 px-3 py-2 text-sm text-muted"
                  />
                </label>
              </div>

              <div className="rounded-control border border-border bg-surface-2/50 p-3 text-xs space-y-1">
                <p className="font-bold text-fg">
                  SMTP Status: {settingsData.email.configured ? "SMTP Configured & Ready" : "SMTP Not Configured"}
                </p>
                <p className="text-muted">
                  Host: {settingsData.email.smtpHost || "Unset"} · Port: {settingsData.email.smtpPort} · Secure TLS:{" "}
                  {settingsData.email.smtpSecure ? "Enabled (rejectUnauthorized: true)" : "STARTTLS (rejectUnauthorized: true)"}
                </p>
                <p className="text-muted">
                  Mailbox User: {settingsData.email.smtpUser || "Unset"} · App Password:{" "}
                  {settingsData.email.passwordConfigured ? "Configured (Hidden)" : "Missing"}
                </p>
                {settingsData.email.smtpHost.toLowerCase().includes("gmail") && !settingsData.email.senderMatchesSmtpUser && (
                  <p className="text-warning font-semibold">
                    Sender email should match your authenticated Gmail SMTP_USER address.
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-1">
                {(
                  [
                    { key: "emailAutomationEnabled", label: "Enable Automated Workflow Emails (Work/Quote/Payment reminders)" },
                    { key: "fcmNotificationsEnabled", label: "Enable Firebase Cloud Messaging (FCM) Push Fan-Out" },
                    { key: "approvalRequiredForScheduled", label: "Require Admin Approval Before Scheduled Reminders Dispatch" },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="flex items-center gap-2.5 text-xs font-medium text-fg">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsData.config[item.key])}
                      onChange={(e) =>
                        setSettingsData((prev) =>
                          prev
                            ? { ...prev, config: { ...prev.config, [item.key]: e.target.checked } }
                            : prev
                        )
                      }
                      className="h-4 w-4 accent-accent"
                    />
                    {item.label}
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={busyId === "save-settings"}
                className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg hover:bg-accent-hover"
              >
                Save Automation Settings
              </button>
            </form>
          </Card>

          <div className="space-y-5">
            <Card className="space-y-3">
              <h2 className="text-sm font-extrabold text-fg">Send Test Email</h2>
              <form onSubmit={handleTestEmail} className="space-y-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="email"
                    required
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="recipient@example.com"
                    className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  />
                  <select
                    value={testTemplateKey}
                    onChange={(e) => setTestTemplateKey(e.target.value)}
                    className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
                  >
                    {templates.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyId === "test-email" || !settingsData.email.configured}
                  className="inline-flex items-center gap-1.5 rounded-control bg-fg px-4 py-2 text-xs font-bold text-bg disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Dispatch Test Email
                </button>
                {!settingsData.email.configured && (
                  <p className="text-[11px] text-warning">{settingsData.email.reason}</p>
                )}
              </form>
            </Card>

            <Card className="space-y-3">
              <h2 className="text-sm font-extrabold text-fg">Email Opt-Out / Suppression List</h2>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={newSuppressEmail}
                  onChange={(e) => setNewSuppressEmail(e.target.value)}
                  placeholder="client@domain.com"
                  className="flex-1 rounded-control border border-border bg-surface px-3 py-2 text-xs text-fg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newSuppressEmail.trim()) return;
                    await addEmailSuppression(newSuppressEmail.trim(), "MANUAL_OPT_OUT");
                    setNewSuppressEmail("");
                    await loadAll();
                  }}
                  className="rounded-control border border-border bg-surface-2 px-3 py-2 text-xs font-bold text-fg"
                >
                  Add
                </button>
              </div>
              {suppressions.length === 0 ? (
                <p className="text-xs text-muted">No suppressed addresses.</p>
              ) : (
                <ul className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
                  {suppressions.map((item) => (
                    <li
                      key={item.email}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                    >
                      <span>
                        <strong>{item.email}</strong> <span className="text-muted">({item.reason})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void removeEmailSuppression(item.email).then(loadAll)}
                        className="text-danger hover:opacity-75"
                        aria-label={`Remove ${item.email}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
