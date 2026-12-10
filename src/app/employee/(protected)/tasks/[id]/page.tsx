"use client";

import { FormEvent, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarDays, ExternalLink, History, Loader2, Play, RefreshCw, Send, Upload } from "lucide-react";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { uploadWorkDeliverables } from "@/lib/api/files";
import { getWork, reportWorkBlocker, requestWorkDeadlineExtension, submitWorkVersion, toggleWorkChecklistItem, updateWorkProgress } from "@/lib/api/works";
import { formatDate, formatDateTime } from "@/lib/format";
import { DeliveryList } from "@/components/deliveries/DeliveryList";
import { ExecutionWorkflowPanel } from "@/components/work/ExecutionWorkflowPanel";
import { useAuth } from "@/lib/auth-context";
import { useLiveSync } from "@/lib/live-sync";
import type { Work } from "@/lib/types";

const lifecycle = ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "COMPLETED"];
const blockerCategories = ["Waiting for client information","Waiting for approval","Technical issue","Resource unavailable","Dependency on another task","Server or hosting issue","Other"];

export default function EmployeeTaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const [work, setWork] = useState<Work | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [completedWork, setCompletedWork] = useState("");
  const [nextActivity, setNextActivity] = useState("");
  const [progressNote, setProgressNote] = useState("");
  const [blockerOpen, setBlockerOpen] = useState(false);
  const [blockerCategory, setBlockerCategory] = useState(blockerCategories[2]);
  const [blockerDescription, setBlockerDescription] = useState("");
  const [blockerDate, setBlockerDate] = useState("");
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [requestedDeadline, setRequestedDeadline] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [submissionSummary, setSubmissionSummary] = useState("");
  const [completedDeliverables, setCompletedDeliverables] = useState("");
  const [submissionRemarks, setSubmissionRemarks] = useState("");
  const [externalLinks, setExternalLinks] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const load = useCallback(async () => {
    try {
      setError("");
      const loaded = await getWork(id) ?? null;
      setWork((prev) => {
        if (prev === undefined && loaded) setProgress(loaded.progress);
        return loaded;
      });
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load this work order."); }
  }, [id]);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  useLiveSync(["works", "deliveries", "feedback", "complaints"], () => {
    void load();
  }, { enabled: busy === "" && !submissionOpen && !blockerOpen && !extensionOpen });

  async function runAction(name: string, action: () => Promise<void>) {
    setBusy(name); setError(""); setNotice("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The action could not be completed."); }
    finally { setBusy(""); }
  }

  async function startOrUpdate(start = false) {
    await runAction("progress", async () => {
      const updated = await updateWorkProgress(id, {
        start, progress, completedWork: completedWork.trim(), nextPlannedActivity: nextActivity.trim(),
        progressNote: progressNote.trim(), idempotencyKey: crypto.randomUUID(),
      });
      if (!updated) throw new Error("Work order not found.");
      setWork(updated); setCompletedWork(""); setNextActivity(""); setNotice(start ? "Work started." : "Progress updated.");
    });
  }

  async function toggleChecklist(itemId: string, completed: boolean) {
    await runAction(`checklist-${itemId}`, async () => {
      setWork(await toggleWorkChecklistItem(id, itemId, completed));
      setNotice(completed ? "Checklist item completed." : "Checklist item reopened.");
    });
  }

  async function submitBlocker(event: FormEvent) {
    event.preventDefault();
    await runAction("blocker", async () => {
      setWork(await reportWorkBlocker(id, { category: blockerCategory, description: blockerDescription.trim(), expectedResolutionDate: blockerDate || undefined }));
      setBlockerOpen(false); setBlockerDescription(""); setNotice("Blocker reported to Master Admin.");
    });
  }

  async function submitExtension(event: FormEvent) {
    event.preventDefault();
    await runAction("extension", async () => {
      setWork(await requestWorkDeadlineExtension(id, { requestedDeadline, reason: extensionReason.trim() }));
      setExtensionOpen(false); setExtensionReason(""); setRequestedDeadline(""); setNotice("Deadline extension requested.");
    });
  }

  async function submitVersion(event: FormEvent) {
    event.preventDefault();
    await runAction("submission", async () => {
      const uploaded = files.length ? await uploadWorkDeliverables(id, files) : [];
      const links = externalLinks.split("\n").map((value) => value.trim()).filter(Boolean).map((url) => ({ label: "Deliverable", url }));
      setWork(await submitWorkVersion(id, {
        summary: submissionSummary.trim(), completedDeliverables: completedDeliverables.trim(),
        remarks: submissionRemarks.trim(), externalLinks: links, fileIds: uploaded.map((file) => file.id),
      }));
      setSubmissionOpen(false); setSubmissionSummary(""); setCompletedDeliverables(""); setSubmissionRemarks(""); setExternalLinks(""); setFiles([]);
      setNotice("Work submitted for Master Admin review.");
    });
  }

  if (work === null) return <div className="rounded-card border border-border bg-surface p-6"><h1 className="font-bold">Work order not found or access revoked</h1><Link href="/employee/tasks" className="mt-3 inline-flex items-center gap-2 text-sm text-accent"><ArrowLeft className="h-4 w-4" />Back to My Tasks</Link></div>;
  if (work === undefined) return <p className="py-16 text-center text-sm text-muted">{error || "Loading task…"}</p>;

  const canUpdate = work.employeeId === user?.employeeId && ["ASSIGNED","IN_PROGRESS","CHANGES_REQUESTED"].includes(work.status);
  const checklist = [...(work.checklist || [])].sort((a,b) => a.displayOrder-b.displayOrder);
  const completedChecklist = checklist.filter((item) => item.completed).length;
  const checklistPercent = checklist.length ? Math.round((completedChecklist/checklist.length)*100) : null;
  const revision = work.revisionHistory?.[work.revisionHistory.length-1];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><Link href="/employee/tasks" className="inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" />Back to My Tasks</Link><button onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-control border border-border px-3 py-1.5 text-xs font-bold"><RefreshCw className="h-3.5 w-3.5" />Refresh</button></div>

      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold text-muted">{work.code} · {work.service}</p><h1 className="mt-1 text-xl font-extrabold">{work.title}</h1><p className="mt-1 text-sm text-muted">{work.clientName}</p></div><StatusBadge status={work.status} /></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div><p className="text-[10px] font-bold uppercase text-muted">Priority</p><div className="mt-1"><PriorityBadge priority={work.priority} /></div></div>
          <div><p className="text-[10px] font-bold uppercase text-muted">Assigned</p><p className="mt-1 text-xs font-bold">{work.assignedAt ? formatDate(work.assignedAt) : "—"}</p></div>
          <div><p className="text-[10px] font-bold uppercase text-muted">Assigned by</p><p className="mt-1 text-xs font-bold">{work.assignedByName || "Master Admin"}</p></div>
          <div><p className="text-[10px] font-bold uppercase text-muted">Deadline</p><p className="mt-1 flex items-center gap-1 text-xs font-bold"><CalendarDays className="h-3.5 w-3.5" />{formatDate(work.deadline)}</p></div>
          <div><p className="text-[10px] font-bold uppercase text-muted">Progress</p><p className="mt-1 text-sm font-extrabold">{work.progress}%</p></div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${work.progress}%` }} /></div>
        <ol className="mt-4 flex flex-wrap gap-2">
          {lifecycle.map((status) => <li key={status} className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${work.status === status ? "border-accent bg-accent-soft text-accent" : "border-border text-muted"}`}>{status.replaceAll("_"," ")}</li>)}
          {work.status === "CHANGES_REQUESTED" && <li className="rounded-full border border-warning/30 bg-warning-soft px-2.5 py-1 text-[10px] font-bold text-warning">CHANGES REQUESTED</li>}
        </ol>
      </section>

      {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-control border border-success/30 bg-success-soft p-3 text-sm text-success">{notice}</p>}

      {work.status === "CHANGES_REQUESTED" && revision && <section className="rounded-card border border-warning/30 bg-warning-soft p-4"><h2 className="font-bold text-warning">Admin feedback</h2><p className="mt-1 text-sm">{revision.notes}</p></section>}
      {work.blocker?.category && work.blocker.status === "ACTIVE" && <section className="flex items-start gap-2 rounded-card border border-danger/30 bg-danger-soft p-4 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4" /><div><b>Active blocker:</b> {work.blocker.description}</div></section>}

      <section className="rounded-card border border-border bg-surface p-5">
        <h2 className="text-sm font-extrabold">Next action</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {work.status === "ASSIGNED" && <button disabled={busy==="progress"} onClick={() => void startOrUpdate(true)} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg"><Play className="mr-1 inline h-4 w-4" />Start Work</button>}
          {["IN_PROGRESS","CHANGES_REQUESTED"].includes(work.status) && <button onClick={() => setSubmissionOpen(true)} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg"><Send className="mr-1 inline h-4 w-4" />Submit for Review</button>}
          {work.status === "SUBMITTED" && <p className="text-sm text-muted">Awaiting Master Admin review.</p>}
          {work.status === "APPROVED" && <p className="text-sm text-success">Approved. Awaiting completion confirmation.</p>}
          {work.status === "COMPLETED" && <p className="text-sm text-success">Work completed.</p>}
        </div>
      </section>

      <section className="rounded-card border border-border bg-surface p-5">
        <h2 className="text-sm font-extrabold">Work Requirements</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
          <div><p className="text-[10px] font-bold uppercase text-muted">Description</p><p className="mt-1 whitespace-pre-wrap">{work.description || "No description provided."}</p></div>
          {work.scope && <div><p className="text-[10px] font-bold uppercase text-muted">Scope</p><p className="mt-1 whitespace-pre-wrap">{work.scope}</p></div>}
          {work.deliverables && <div><p className="text-[10px] font-bold uppercase text-muted">Expected deliverables</p><p className="mt-1 whitespace-pre-wrap">{work.deliverables}</p></div>}
        </div>
      </section>

      {checklist.length > 0 && <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">Work Checklist</h2><span className="text-xs font-bold">{completedChecklist}/{checklist.length} · {checklistPercent}%</span></div>
        <div className="mt-2 h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${checklistPercent}%` }} /></div>
        <div className="mt-3 space-y-2">{checklist.map((item) => <label key={item.id} className="flex items-start gap-2 rounded-control border border-border p-3 text-sm"><input type="checkbox" checked={item.completed} disabled={!canUpdate || busy!==""} onChange={(event) => void toggleChecklist(item.id, event.target.checked)} className="mt-0.5" /><span><b>{item.title}</b>{item.required && <span className="ml-1 text-[10px] text-danger">Required</span>}{item.description && <span className="block text-xs text-muted">{item.description}</span>}</span></label>)}</div>
      </section>}

      {canUpdate && <section className="rounded-card border border-border bg-surface p-5">
        <h2 className="text-sm font-extrabold">Progress & Updates</h2>
        {!work.checklistProgressEnabled && <label className="mt-3 block text-xs font-bold text-muted">Progress {progress}%<input type="range" min="0" max="100" value={progress} onChange={(event) => setProgress(Number(event.target.value))} className="mt-2 w-full" /></label>}
        {work.checklistProgressEnabled && <p className="mt-2 text-xs text-muted">Progress is calculated from completed checklist items.</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><textarea rows={3} value={completedWork} onChange={(e)=>setCompletedWork(e.target.value)} placeholder="What work was completed?" className="rounded-control border border-border px-3 py-2 text-sm" /><textarea rows={3} value={nextActivity} onChange={(e)=>setNextActivity(e.target.value)} placeholder="Next planned activity" className="rounded-control border border-border px-3 py-2 text-sm" /></div>
        <input value={progressNote} onChange={(e)=>setProgressNote(e.target.value)} placeholder="Optional update notes" className="mt-3 w-full rounded-control border border-border px-3 py-2 text-sm" />
        <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy==="progress"} onClick={() => void startOrUpdate(false)} className="rounded-control border border-border px-3 py-2 text-xs font-bold">Save Progress</button><button onClick={() => setBlockerOpen(true)} className="rounded-control border border-danger/30 px-3 py-2 text-xs font-bold text-danger">Report Blocker</button><button onClick={() => setExtensionOpen(true)} className="rounded-control border border-border px-3 py-2 text-xs font-bold">Request Deadline Extension</button></div>
      </section>}

      {submissionOpen && <section className="rounded-card border border-accent/30 bg-surface p-5"><h2 className="text-sm font-extrabold">Submit Work for Review</h2><form onSubmit={submitVersion} className="mt-3 space-y-3"><input required value={submissionSummary} onChange={(e)=>setSubmissionSummary(e.target.value)} placeholder="Submission summary *" className="w-full rounded-control border border-border px-3 py-2 text-sm" /><textarea rows={3} value={completedDeliverables} onChange={(e)=>setCompletedDeliverables(e.target.value)} placeholder="Completed deliverables" className="w-full rounded-control border border-border px-3 py-2 text-sm" /><textarea rows={2} value={submissionRemarks} onChange={(e)=>setSubmissionRemarks(e.target.value)} placeholder="Remarks" className="w-full rounded-control border border-border px-3 py-2 text-sm" /><textarea rows={3} value={externalLinks} onChange={(e)=>setExternalLinks(e.target.value)} placeholder={"External deliverable links (one HTTPS URL per line)"} className="w-full rounded-control border border-border px-3 py-2 text-sm" /><label className="flex cursor-pointer items-center gap-2 rounded-control border border-dashed border-border p-3 text-xs"><Upload className="h-4 w-4" />Attach deliverables<input type="file" multiple onChange={(e)=>setFiles(Array.from(e.target.files || []))} className="hidden" /></label>{files.length>0 && <p className="text-xs text-muted">{files.length} file(s) selected</p>}<div className="flex gap-2"><button disabled={busy==="submission"} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">{busy==="submission"?<Loader2 className="mr-1 inline h-4 w-4 animate-spin"/>:<Send className="mr-1 inline h-4 w-4"/>}Submit</button><button type="button" onClick={()=>setSubmissionOpen(false)} className="rounded-control border border-border px-4 py-2 text-xs font-bold">Cancel</button></div></form></section>}

      {blockerOpen && <section className="rounded-card border border-danger/30 bg-surface p-5"><h2 className="text-sm font-extrabold">Report Blocker</h2><form onSubmit={submitBlocker} className="mt-3 space-y-3"><select value={blockerCategory} onChange={(e)=>setBlockerCategory(e.target.value)} className="w-full rounded-control border border-border px-3 py-2 text-sm">{blockerCategories.map((category)=><option key={category}>{category}</option>)}</select><textarea required rows={3} value={blockerDescription} onChange={(e)=>setBlockerDescription(e.target.value)} placeholder="Blocker description" className="w-full rounded-control border border-border px-3 py-2 text-sm" /><input type="date" value={blockerDate} onChange={(e)=>setBlockerDate(e.target.value)} className="rounded-control border border-border px-3 py-2 text-sm" /><div className="flex gap-2"><button disabled={busy==="blocker"} className="rounded-control bg-danger px-4 py-2 text-xs font-bold text-white">Report</button><button type="button" onClick={()=>setBlockerOpen(false)} className="rounded-control border border-border px-4 py-2 text-xs font-bold">Cancel</button></div></form></section>}

      {extensionOpen && <section className="rounded-card border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Request Deadline Extension</h2><form onSubmit={submitExtension} className="mt-3 space-y-3"><p className="text-xs text-muted">Current deadline: {formatDate(work.deadline)}</p><input required type="date" value={requestedDeadline} onChange={(e)=>setRequestedDeadline(e.target.value)} className="rounded-control border border-border px-3 py-2 text-sm" /><textarea required rows={3} value={extensionReason} onChange={(e)=>setExtensionReason(e.target.value)} placeholder="Reason" className="w-full rounded-control border border-border px-3 py-2 text-sm" /><div className="flex gap-2"><button disabled={busy==="extension"} className="rounded-control bg-accent px-4 py-2 text-xs font-bold text-accent-fg">Request Extension</button><button type="button" onClick={()=>setExtensionOpen(false)} className="rounded-control border border-border px-4 py-2 text-xs font-bold">Cancel</button></div></form></section>}

      {(work.submissions?.length || 0) > 0 && <section className="rounded-card border border-border bg-surface p-5"><h2 className="flex items-center gap-2 text-sm font-extrabold"><History className="h-4 w-4" />Submission History</h2><div className="mt-3 space-y-2">{[...(work.submissions || [])].reverse().map((submission)=><article key={submission.id} className="rounded-control border border-border p-3"><div className="flex items-center justify-between gap-2"><b className="text-sm">Version {submission.version}</b><span className="text-xs text-muted">{submission.reviewStatus.replaceAll("_"," ")}</span></div><p className="mt-1 text-sm">{submission.summary}</p>{submission.feedback && <p className="mt-2 text-xs text-warning">Feedback: {submission.feedback}</p>}<p className="mt-1 text-xs text-muted">{formatDateTime(submission.submittedAt)}</p>{submission.externalLinks?.map((link)=><a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-accent"><ExternalLink className="h-3 w-3" />{link.label || link.url}</a>)}</article>)}</div></section>}

      <ExecutionWorkflowPanel work={work} onChanged={load} />
      <DeliveryList compact workId={work.id} />

      <section className="rounded-card border border-border bg-surface p-5"><h2 className="flex items-center gap-2 text-sm font-extrabold"><History className="h-4 w-4" />Recent Activity</h2><div className="mt-3 space-y-2">{[...(work.activity || [])].reverse().slice(0,8).map((item)=><div key={item.id} className="border-b border-border pb-2 text-xs last:border-0"><div className="flex justify-between gap-2"><b>{item.label}</b><span className="text-muted">{formatDateTime(item.timestamp)}</span></div>{item.description && <p className="mt-1 text-muted">{item.description}</p>}</div>)}</div></section>
    </div>
  );
}
