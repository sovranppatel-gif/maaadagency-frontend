"use client";

import { use, useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, History, RefreshCw, UserPlus } from "lucide-react";
import { AssignmentModal } from "@/components/master-admin/AssignmentModal";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { useDirectory } from "@/lib/directory";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  getWork,
  markCompleted,
  replaceWorkChecklist,
  resolveWorkBlocker,
  reviewWorkDeadlineExtension,
  reviewWorkSubmission,
  assignWork,
} from "@/lib/api/works";
import { FeedbackRelatedSection } from "@/components/feedback/FeedbackIntegration";
import { WorkDeliverySection } from "@/components/deliveries/WorkDeliverySection";
import { ExecutionWorkflowPanel } from "@/components/work/ExecutionWorkflowPanel";
import { useLiveSync } from "@/lib/live-sync";
import { poStatusLabel, poStatusTone } from "@/lib/api/purchaseOrders";
import type { Work } from "@/lib/types";

export default function WorkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [work, setWork] = useState<Work | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [checklistDraft, setChecklistDraft] = useState("");
  const { employeeById, employees } = useDirectory();
  const { push } = useToast();

  const load = useCallback(async () => {
    try { setError(""); setWork(await getWork(id) ?? null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Failed to load work."); }
  }, [id]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useLiveSync(["works", "deliveries", "payments", "bills", "feedback", "complaints", "purchase-orders"], () => {
    void load();
  });

  async function handleAssign(employeeId: string) {
    try { await assignWork(id, employeeId); await load(); push({ kind:"success", title:"Work assigned" }); setAssignOpen(false); }
    catch (reason) { push({ kind:"error", title:"Could not assign work", description: reason instanceof Error ? reason.message : "Please try again." }); }
  }
  async function handleReview(submissionId: string, decision: "APPROVE"|"CHANGES_REQUESTED") {
    try {
      await reviewWorkSubmission(id, { submissionId, decision, feedback: feedback.trim() || undefined });
      setFeedback(""); await load();
      push({ kind: decision === "APPROVE" ? "success" : "info", title: decision === "APPROVE" ? "Submission approved" : "Changes requested" });
    } catch (reason) { push({ kind:"error", title:"Review failed", description: reason instanceof Error ? reason.message : "Please try again." }); }
  }
  async function addChecklistItem() {
    if (!work || !checklistDraft.trim()) return;
    try {
      const items: Array<{id?:string;title:string;description?:string;required:boolean;displayOrder:number}> =
        [...(work.checklist || [])].map((item, index) => ({ id:item.id, title:item.title, description:item.description, required:item.required, displayOrder:index }));
      items.push({ title:checklistDraft.trim(), description:"", required:false, displayOrder:items.length });
      setWork(await replaceWorkChecklist(id, Boolean(work.checklistProgressEnabled), items));
      setChecklistDraft("");
    } catch (reason) { push({ kind:"error", title:"Could not update checklist", description: reason instanceof Error ? reason.message : "Please try again." }); }
  }

  if (work === null) return <div className="rounded-card border border-border p-6">Work order not found.</div>;
  if (work === undefined) return <p className="py-16 text-center text-sm text-muted">{error || "Loading work…"}</p>;
  const employee = employeeById(work.employeeId);
  const checklist = [...(work.checklist || [])].sort((a,b)=>a.displayOrder-b.displayOrder);
  const checklistPercent = checklist.length ? Math.round(checklist.filter((item)=>item.completed).length/checklist.length*100) : null;
  const latestSubmission = [...(work.submissions || [])].reverse()[0];
  const pendingExtensions = (work.deadlineExtensions || []).filter((item)=>item.status==="PENDING");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><button onClick={()=>history.back()} className="inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" />Back to Work Management</button><button onClick={()=>void load()} className="inline-flex items-center gap-1.5 rounded-control border border-border px-3 py-1.5 text-xs font-bold"><RefreshCw className="h-3.5 w-3.5" />Refresh</button></div>
      <section className="rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><h1 className="text-xl font-extrabold">{work.title}</h1><span className="rounded bg-surface-2 px-2 py-0.5 text-xs font-bold text-muted">{work.code}</span></div><p className="mt-1 text-sm text-muted">{work.clientName}{work.quotationNumber ? ` · ${work.quotationNumber}${work.quotationVersion ? ` v${work.quotationVersion}`:""}`:""}</p><div className="mt-2 flex flex-wrap items-center gap-2"><PriorityBadge priority={work.priority} /><StatusBadge status={work.status} />{work.purchaseOrderSummary && <span className={`rounded-control px-2 py-0.5 text-[11px] font-bold uppercase ${poStatusTone(work.purchaseOrderSummary.status)}`}>{poStatusLabel(work.purchaseOrderSummary.status)}{work.purchaseOrderSummary.poNumber ? ` · ${work.purchaseOrderSummary.poNumber}` : ""}{work.purchaseOrderSummary.hasAmountDiscrepancy ? " (Amount Diff)" : ""}</span>}</div></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>setAssignOpen(true)} className="rounded-control border border-border px-3 py-2 text-xs font-bold"><UserPlus className="mr-1 inline h-4 w-4" />{employee ? "Reassign":"Assign"}</button>
            {work.status==="SUBMITTED" && latestSubmission && <><button onClick={()=>handleReview(latestSubmission.id,"CHANGES_REQUESTED")} className="rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-xs font-bold text-warning">Request Changes</button><button onClick={()=>handleReview(latestSubmission.id,"APPROVE")} className="rounded-control bg-success px-3 py-2 text-xs font-bold text-white">Approve Work</button></>}
            {work.status==="APPROVED" && <button onClick={async()=>{await markCompleted(id); await load();}} className="rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg"><CheckCircle2 className="mr-1 inline h-4 w-4" />Mark Completed</button>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5"><div><p className="text-[10px] font-bold text-muted">Employee</p><p className="mt-1 text-xs font-bold">{employee?.name || "Unassigned"}</p></div><div><p className="text-[10px] font-bold text-muted">Deadline</p><p className="mt-1 text-xs font-bold">{formatDate(work.deadline)}</p></div><div><p className="text-[10px] font-bold text-muted">Progress</p><p className="mt-1 text-xs font-bold">{work.progress}%</p></div><div><p className="text-[10px] font-bold text-muted">Checklist</p><p className="mt-1 text-xs font-bold">{checklistPercent===null?"No checklist":`${checklistPercent}%`}</p></div><div><p className="text-[10px] font-bold text-muted">Sales Owner</p><p className="mt-1 text-xs font-bold">{work.salesEmployeeName || "—"}</p></div></div>
      </section>

      {work.blocker?.category && work.blocker.status==="ACTIVE" && <section className="rounded-card border border-danger/30 bg-danger-soft p-4"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-danger">Active blocker</h2><p className="mt-1 text-sm">{work.blocker.category}: {work.blocker.description}</p></div><button onClick={async()=>{await resolveWorkBlocker(id); await load();}} className="rounded-control border border-danger/30 px-3 py-2 text-xs font-bold text-danger">Resolve</button></div></section>}

      {pendingExtensions.length>0 && <section className="rounded-card border border-warning/30 bg-warning-soft p-4"><h2 className="font-bold">Pending deadline extensions</h2>{pendingExtensions.map((item)=><div key={item.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm"><div><b>{formatDate(item.requestedDeadline)}</b><span className="ml-2 text-xs">{item.reason}</span></div><div className="flex gap-2"><button onClick={async()=>{await reviewWorkDeadlineExtension(id,item.id,{decision:"APPROVE"});await load();}} className="rounded-control bg-success px-3 py-1.5 text-xs font-bold text-white">Approve</button><button onClick={async()=>{await reviewWorkDeadlineExtension(id,item.id,{decision:"REJECT",reviewNote:"Not approved"});await load();}} className="rounded-control border border-border px-3 py-1.5 text-xs font-bold">Reject</button></div></div>)}</section>}

      <ExecutionWorkflowPanel work={work} admin employees={employees} onChanged={load} />
      <WorkDeliverySection workId={work.id} />
      <FeedbackRelatedSection admin workId={work.id} />

      <section className="rounded-card border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Work Checklist</h2>{checklist.length>0?<><div className="mt-2 h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{width:`${checklistPercent}%`}} /></div><div className="mt-3 space-y-2">{checklist.map((item)=><div key={item.id} className="flex items-start gap-2 rounded-control border border-border p-3 text-sm"><span className={item.completed?"text-success":"text-muted"}>{item.completed?"✓":"○"}</span><div><b>{item.title}</b>{item.required&&<span className="ml-1 text-[10px] text-danger">Required</span>}<p className="text-xs text-muted">{item.description||"No description"}</p></div></div>)}</div></>:<p className="mt-2 text-xs text-muted">No checklist items.</p>}<div className="mt-3 flex gap-2"><input value={checklistDraft} onChange={(e)=>setChecklistDraft(e.target.value)} placeholder="Add checklist item" className="flex-1 rounded-control border border-border px-3 py-2 text-sm" /><button onClick={()=>void addChecklistItem()} className="rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg">Add</button></div></section>

      {work.status==="SUBMITTED" && latestSubmission && <section className="rounded-card border border-accent/30 bg-surface p-5"><h2 className="text-sm font-extrabold">Latest submission · Version {latestSubmission.version}</h2><p className="mt-2 text-sm">{latestSubmission.summary}</p>{latestSubmission.completedDeliverables&&<p className="mt-2 text-xs text-muted">Deliverables: {latestSubmission.completedDeliverables}</p>}<p className="mt-1 text-xs text-muted">Submitted {formatDateTime(latestSubmission.submittedAt)} by {latestSubmission.submittedByName}</p>{latestSubmission.externalLinks.map((link)=><a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 text-xs text-accent"><ExternalLink className="h-3 w-3" />{link.label||link.url}</a>)}
        <textarea rows={3} value={feedback} onChange={(e)=>setFeedback(e.target.value)} placeholder="Review feedback (required for changes)" className="mt-3 w-full rounded-control border border-border px-3 py-2 text-sm" />
      </section>}

      {(work.submissions?.length ?? 0)>0 && <section className="rounded-card border border-border bg-surface p-5"><h2 className="flex items-center gap-2 text-sm font-extrabold"><History className="h-4 w-4" />Submission history</h2><div className="mt-3 space-y-2">{[...(work.submissions||[])].reverse().map((submission)=><div key={submission.id} className="rounded-control border border-border p-3"><div className="flex justify-between"><b>Version {submission.version}</b><span className="text-xs text-muted">{submission.reviewStatus.replaceAll("_"," ")}</span></div><p className="mt-1 text-sm">{submission.summary}</p>{submission.feedback&&<p className="mt-2 text-xs text-warning">{submission.feedback}</p>}</div>)}</div></section>}

      <section className="rounded-card border border-border bg-surface p-5"><h2 className="flex items-center gap-2 text-sm font-extrabold"><History className="h-4 w-4" />Recent activity</h2><div className="mt-3 space-y-2">{[...(work.activity||[])].reverse().slice(0,10).map((item)=><div key={item.id} className="flex justify-between gap-2 border-b border-border py-2 text-xs last:border-0"><div><b>{item.label}</b>{item.description&&<p className="text-muted">{item.description}</p>}</div><span className="shrink-0 text-muted">{formatDateTime(item.timestamp)}</span></div>)}</div></section>
      <AssignmentModal open={assignOpen} onClose={()=>setAssignOpen(false)} title={employee?"Reassign work":"Assign work"} description={work.title} onAssign={handleAssign}/>
    </div>
  );
}
