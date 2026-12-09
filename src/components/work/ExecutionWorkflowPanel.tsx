"use client";

import { useState, type FormEvent } from "react";
import type { Work, Employee, DisplayLocation, OperationalAssignment } from "@/lib/types";
import * as api from "@/lib/api/executionWorkflows";
import { reportWorkBlocker } from "@/lib/api/works";
import { uploadWorkDeliverables } from "@/lib/api/files";
import { http } from "@/lib/http";
import { formatDate, formatDateTime } from "@/lib/format";

const box = "rounded-xl border border-border bg-surface p-4 space-y-3";
const input = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";
const button = "rounded-lg border border-border px-3 py-2 text-xs font-bold disabled:opacity-40";
type Field = { name: string; label: string; type?: string; required?: boolean };
function EntryForm({ fields, submit, label, busy }: { fields: Field[]; submit: (data: Record<string, string | number>) => Promise<void>; label: string; busy: boolean }) {
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data: Record<string, string | number> = {};
    const values = new FormData(form);
    for (const field of fields) {
      const value = String(values.get(field.name) || "").trim();
      if (value) data[field.name] = field.type === "number" ? Number(value) : value;
    }
    await submit(data);
  }
  return <form onSubmit={(event) => void send(event)} className="grid gap-3 sm:grid-cols-2">{fields.map((field) => <label key={field.name} className="text-xs">{field.label}<input name={field.name} type={field.type || "text"} required={field.required} min={field.type === "number" ? field.name === "latitude" ? -90 : field.name === "longitude" ? -180 : 0 : undefined} step={field.type === "number" ? "any" : undefined} className={input} /></label>)}<button disabled={busy} className={button}>{label}</button></form>;
}
const printFields: Field[] = [
  {name:"productName",label:"Product name",required:true},{name:"materialType",label:"Material"},
  {name:"orderedQuantity",label:"Required quantity",type:"number",required:true},{name:"width",label:"Width",type:"number"},{name:"height",label:"Height",type:"number"},
  {name:"measurementUnit",label:"Measurement unit"},{name:"finishingRequirements",label:"Finishing requirements"},{name:"designInstructions",label:"Design instructions"},{name:"productionRemarks",label:"Production remarks"},{name:"expectedCompletionDate",label:"Expected completion",type:"date"},
];
const locationFields: Field[] = [
  {name:"locationName",label:"Location name",required:true},{name:"address",label:"Complete address",required:true},{name:"displayType",label:"Display type",required:true},
  {name:"mapLink",label:"Map link",type:"url"},{name:"latitude",label:"Latitude",type:"number"},{name:"longitude",label:"Longitude",type:"number"},
  {name:"width",label:"Width",type:"number"},{name:"height",label:"Height",type:"number"},{name:"measurementUnit",label:"Measurement unit"},{name:"installationInstructions",label:"Installation instructions"},
  {name:"scheduledInstallationDate",label:"Scheduled installation",type:"date"},{name:"installationDeadline",label:"Installation deadline",type:"date"},{name:"campaignStartDate",label:"Campaign start",type:"date"},{name:"campaignEndDate",label:"Campaign end",type:"date"},{name:"remarks",label:"Remarks"},
];
const transitions: Record<string, DisplayLocation["status"][]> = {
  PENDING_CONFIRMATION:["LOCATION_CONFIRMED","MATERIAL_PENDING"], LOCATION_CONFIRMED:["MATERIAL_PENDING","READY_FOR_INSTALLATION"], MATERIAL_PENDING:["READY_FOR_INSTALLATION"], READY_FOR_INSTALLATION:["INSTALLATION_SCHEDULED"], INSTALLATION_SCHEDULED:["INSTALLATION_IN_PROGRESS"], INSTALLATION_IN_PROGRESS:["INSTALLED"], INSTALLED:["PROOF_SUBMITTED"], PROOF_SUBMITTED:["DISPLAY_LIVE"], DISPLAY_LIVE:["CAMPAIGN_COMPLETED"], CAMPAIGN_COMPLETED:["REMOVAL_PENDING","REMOVED"], REMOVAL_PENDING:["REMOVED"], REMOVED:[],
};

export function ExecutionWorkflowPanel({ work, admin = false, employees = [], onChanged }: { work: Work; admin?: boolean; employees?: Employee[]; onChanged: () => Promise<void> }) {
  const [tab, setTab] = useState("Work Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [templates, setTemplates] = useState<api.ExecutionWorkflowTemplate[]>([]);
  const type = work.executionWorkflow?.workflowType || "GENERAL";
  const printing = ["PRINTING", "PRINTING_AND_DISPLAY"].includes(type);
  const display = ["DISPLAY", "PRINTING_AND_DISPLAY"].includes(type);
  const summary = work.executionSummary;
  const locked = ["SUBMITTED", "APPROVED", "COMPLETED"].includes(work.status);
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await onChanged(); setNotice("Execution update saved."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Update failed"); }
    finally { setBusy(false); }
  }
  async function download(fileId: string) {
    const blob = await http.getBlob(`/files/${encodeURIComponent(fileId)}/download`);
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `evidence-${fileId}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function upload(scopeType: "STAGE" | "PRINTING_ITEM" | "DISPLAY_LOCATION", scopeId: string, attach: (ids: string[]) => Promise<unknown>) {
    return <label className={button}>Upload private evidence<input aria-label="Upload private evidence" type="file" multiple disabled={busy || locked} className="mt-2 block max-w-full text-xs" onChange={(event) => { const files = Array.from(event.target.files || []); if (files.length) void run(async () => { const saved = await uploadWorkDeliverables(work.id, files, {executionScopeType:scopeType,executionScopeId:scopeId}); await attach(saved.map((file) => file.id)); }); event.target.value = ""; }} /></label>;
  }
  function assignment(scope: OperationalAssignment["scope"], scopeId = "") {
    if (!admin) return null;
    return <label className="text-xs">Assign responsibility<select aria-label={`Assign ${scope} responsibility`} defaultValue="" className={input} disabled={busy || locked} onChange={(event) => { const employeeId = event.target.value; if (employeeId) void run(() => api.setOperationalAssignments(work.id, [...(work.operationalAssignments || []).filter((item) => item.status === "ACTIVE" && !(item.scope === scope && item.scopeId === scopeId)), {employeeId,scope,scopeId,status:"ACTIVE"}])); }}><option value="">Select employee</option>{employees.filter((employee) => employee.isActive !== false).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></label>;
  }
  if (type === "GENERAL") return admin && !locked ? <section className={box}><h2 className="font-bold">Execution Workflow</h2><p className="text-xs">General work uses the existing checklist and review process.</p><button className={button} disabled={busy} onClick={() => void run(async () => setTemplates(await api.getExecutionTemplates()))}>Add workflow to this work</button>{templates.length > 0 && <select aria-label="Apply execution workflow" className={input} defaultValue="" onChange={(event) => { if (event.target.value) void run(() => api.applyWorkExecutionTemplate(work.id,event.target.value)); }}><option value="">Select template</option>{templates.filter((template) => template.workflowType !== "GENERAL").map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select>}{error && <p role="alert" className="text-sm text-danger">{error}</p>}</section> : null;
  const tabs = ["Work Overview", ...(printing ? ["Printing"] : []), ...(display ? ["Display Locations"] : []), "Evidence & Approvals", "Activity History"];
  return <section className={box}>
    <div><h2 className="font-bold">Execution Workflow · {type.replaceAll("_"," ")}</h2><p className="text-xs text-muted">{work.executionWorkflow?.templateName} · snapshot v{work.executionWorkflow?.templateVersion} · Deadline {formatDate(work.deadline)}</p></div>
    <nav className="flex flex-wrap gap-2">{tabs.map((name) => <button key={name} className={`${button} ${tab === name ? "bg-accent text-accent-fg" : ""}`} onClick={() => setTab(name)}>{name}</button>)}</nav>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}{notice && <p role="status" className="text-xs text-success">{notice}</p>}
    {locked && <div className="flex flex-wrap gap-2">{[...new Set([...(work.executionWorkflow?.stages || []).flatMap((stage) => (stage.evidence || []).map((entry) => entry.fileAssetId)),...(work.designRevisions || []).flatMap((revision) => revision.fileAssetIds),...(work.displayLocations || []).flatMap((location) => (location.installationEvidence || []).map((entry) => entry.fileAssetId))])].map((fileId) => <button className={button} key={fileId} disabled={busy} onClick={() => void run(() => download(fileId))}>Download private evidence</button>)}</div>}
    <fieldset disabled={busy || locked} className="min-w-0 space-y-3">
    {tab === "Work Overview" && <>
      <p className="text-sm">Current action: {summary?.currentStage?.name || "Required stages complete"} · Overall {summary?.overallProgress ?? 0}% · Stages {summary?.stageProgress ?? 0}%</p>
      <progress className="w-full" max={100} value={summary?.overallProgress ?? 0} />
      <p className="text-xs text-muted">Progress combines stages and operational output: equal weights for one operation; 40% stages, 30% printing and 30% installations for combined work.</p>
      {printing && <p className="text-sm">Printing {summary?.printingProgress ?? 0}% · Ordered {summary?.orderedQuantity} · Printed {summary?.printedQuantity} · Usable {summary?.acceptedQuantity} · Rejected {summary?.rejectedQuantity} · Remaining {summary?.remainingQuantity} · {summary?.readyForDelivery ? "Ready for Delivery" : summary?.printingStatus}</p>}
      {display && <p className="text-sm">Locations {summary?.totalLocations} · Installed {summary?.installedLocations} · Pending {summary?.pendingInstallations} · Verified {summary?.verifiedInstallations} · Live {summary?.liveDisplays} · Expiring within 7 days {summary?.campaignsExpiringSoon} · Completed campaigns {summary?.completedCampaigns} · Pending removals {summary?.pendingRemovals}</p>}
      <EntryForm fields={[{name:"description",label:"Operational issue / blocker",required:true}]} label="Report blocker" busy={busy} submit={(data) => run(() => reportWorkBlocker(work.id,{category:"Other",description:String(data.description)}))} />
      {work.blocker?.status === "ACTIVE" && <p className="text-warning">Blocker: {work.blocker.description}</p>}
      <p className="text-xs">Primary assignee: {work.assignedEmployeeName || "Unassigned"}</p>
      {(work.operationalAssignments || []).filter((item) => item.status === "ACTIVE").map((item, index) => <p key={item.id || index} className="text-xs">{employees.find((employee) => employee.id === item.employeeId)?.name || "Assigned employee"} · {item.scope} {item.scopeId && `· ${work.executionWorkflow?.stages.find((stage) => stage.id === item.scopeId)?.name || work.displayLocations?.find((location) => location.id === item.scopeId)?.locationName || work.printingItems?.find((part) => part.id === item.scopeId)?.productName || "Scoped responsibility"}`}{admin && <button className={button} onClick={() => void run(() => api.setOperationalAssignments(work.id,(work.operationalAssignments || []).filter((other) => other.status === "ACTIVE" && other !== item)))}>Revoke</button>}</p>)}
      {printing && assignment("PRINTING")}{display && assignment("DISPLAY")}{assignment("QUALITY")}
    </>}
    {tab === "Printing" && <>
      {admin && <details className={box}><summary className="cursor-pointer font-bold text-sm">Add printing item</summary><EntryForm fields={printFields} label="Add printing item" busy={busy} submit={(data) => run(() => api.addPrintingItem(work.id,data as unknown as Parameters<typeof api.addPrintingItem>[1]))} /></details>}
      {(work.printingItems || []).map((item) => <article key={item.id} className={box}>
        <h3 className="font-bold">{item.productName}</h3><p className="text-xs">{item.materialType} · {item.width} × {item.height} {item.measurementUnit} · Due {formatDate(item.expectedCompletionDate || work.deadline)}</p>
        <p className="text-sm">Ordered {item.orderedQuantity} · Printed {item.printedQuantity} · Accepted {item.acceptedQuantity} · Rejected {item.rejectedQuantity} · Remaining {Math.max(0,item.orderedQuantity-item.acceptedQuantity)}</p>
        <p className="text-xs whitespace-pre-wrap">Finishing: {item.finishingRequirements || "—"}\nDesign: {item.designInstructions || "—"}\nRemarks: {item.productionRemarks || "—"}</p>{assignment("PRINTING",item.id)}
        <details><summary className="cursor-pointer text-sm font-bold">Record production / reprint</summary><EntryForm fields={[{name:"printedDelta",label:"New printed units",type:"number",required:true},{name:"acceptedDelta",label:"New usable units",type:"number",required:true},{name:"rejectedDelta",label:"New rejected units",type:"number",required:true},{name:"reason",label:"Audit reason (required for additional production)"},{name:"note",label:"Production issues / remarks"}]} label="Save production entry" busy={busy} submit={(data) => run(() => api.recordPrintingProduction(work.id,item.id,{...data,printedDelta:Number(data.printedDelta),acceptedDelta:Number(data.acceptedDelta || 0),rejectedDelta:Number(data.rejectedDelta || 0),reprint:item.printedQuantity > 0 && item.rejectedQuantity > 0,idempotencyKey:crypto.randomUUID()}))} /></details>
        <details><summary className="cursor-pointer text-sm">Upload new design revision (client decision recorded separately)</summary>{upload("PRINTING_ITEM",item.id,(fileIds) => api.addDesignRevision(work.id,{printingItemId:item.id,fileIds,instructions:item.designInstructions}))}</details>
        <details><summary className="cursor-pointer text-xs">Production audit ({item.productionHistory?.length || 0})</summary>{item.productionHistory?.map((entry) => <p key={entry.id} className="text-xs">{formatDateTime(entry.recordedAt)} · {entry.recordedByName} · +{entry.printedDelta} printed / +{entry.acceptedDelta} accepted / +{entry.rejectedDelta} rejected · {entry.reason} {entry.note}</p>)}</details>
      </article>)}
    </>}
    {tab === "Display Locations" && <>
      {admin && <details className={box}><summary className="cursor-pointer text-sm font-bold">Add display location</summary><EntryForm fields={locationFields} label="Add location" busy={busy} submit={(data) => run(() => api.addDisplayLocation(work.id,data as unknown as Parameters<typeof api.addDisplayLocation>[1]))} /></details>}
      {(work.displayLocations || []).map((location) => <article className={box} key={location.id}>
        <h3 className="font-bold">{location.locationName} · {location.status.replaceAll("_"," ")}</h3><p className="text-sm">{location.address}</p>{location.mapLink && <a href={location.mapLink} target="_blank" rel="noreferrer" className="text-xs underline">Map</a>}
        <p className="text-xs">{location.displayType} · {location.width} × {location.height} {location.measurementUnit} · Permission/readiness {location.readinessStatus}</p><p className="text-xs whitespace-pre-wrap">{location.installationInstructions}</p>
        <p className="text-xs">Installation {formatDate(location.scheduledInstallationDate || "")} · Actual {formatDate(location.actualInstallationDate || "")} · Deadline {formatDate(location.installationDeadline || work.deadline)} · Campaign {formatDate(location.campaignStartDate || "")} – {formatDate(location.campaignEndDate || "")} · Removal {location.removalStatus}</p><p className="text-warning text-xs">{location.reportedIssues}</p><p className="text-xs">{location.remarks}</p>
        {admin && <select aria-label="Location employee" value={location.responsibleEmployeeId || ""} className={input} onChange={(event) => { if (event.target.value) void run(() => api.updateDisplayLocation(work.id,location.id,{responsibleEmployeeId:event.target.value})); }}><option value="">Assign location employee</option>{employees.filter((employee) => employee.isActive !== false).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>}
        <EntryForm fields={[{name:"actualInstallationDate",label:"Actual installation date",type:"date"},{name:"remarks",label:"Remarks"},{name:"reportedIssues",label:"Reported issues"},...(admin ? [{name:"campaignStartDate",label:"Campaign start",type:"date"},{name:"campaignEndDate",label:"Campaign end",type:"date"},{name:"scheduledInstallationDate",label:"Installation scheduled",type:"date"},{name:"installationDeadline",label:"Installation deadline",type:"date"}] : [])]} label="Update location" busy={busy} submit={(data) => run(() => api.updateDisplayLocation(work.id,location.id,data))} />
        {admin && <label className="text-xs"><input type="checkbox" checked={location.removalRequired} onChange={(event) => void run(() => api.updateDisplayLocation(work.id,location.id,{removalRequired:event.target.checked}))} /> Removal required</label>}
        {printing && admin && <EntryForm fields={[{name:"printingItemId",label:`Material printing item ID (${work.printingItems?.map((part) => `${part.productName}: ${part.id}`).join(", ")})`,required:true},{name:"quantity",label:"Units reserved for this location",type:"number",required:true}]} label="Set material allocation" busy={busy} submit={(data) => run(() => api.updateDisplayLocation(work.id,location.id,{materialRequirements:[{printingItemId:String(data.printingItemId),quantity:Number(data.quantity)}]}))} />}
        <div className="flex flex-wrap gap-2">{(transitions[location.status] || []).filter((status) => (admin || !["DISPLAY_LIVE","CAMPAIGN_COMPLETED","REMOVED"].includes(status)) && (status !== "REMOVAL_PENDING" || location.removalRequired)).map((status) => <button key={status} className={button} onClick={() => void run(async () => { if (status === "REMOVED") await api.updateDisplayLocation(work.id,location.id,{removalDate:new Date().toISOString()}); return api.transitionDisplayLocation(work.id,location.id,status); })}>{status.replaceAll("_"," ")}</button>)}</div>
        {upload("DISPLAY_LOCATION",location.id,(fileIds) => api.addDisplayEvidence(work.id,location.id,{fileIds,type:"COMPLETED_DISPLAY"}))}
        <details><summary className="text-xs cursor-pointer">Before installation / supporting files</summary>{upload("DISPLAY_LOCATION",location.id,(fileIds) => api.addDisplayEvidence(work.id,location.id,{fileIds,type:location.actualInstallationDate ? "INSTALLATION" : "BEFORE_INSTALLATION"}))}{upload("DISPLAY_LOCATION",location.id,(fileIds) => api.addDisplayEvidence(work.id,location.id,{fileIds,type:"SUPPORTING_DOCUMENT"}))}</details>
      </article>)}
    </>}
    {tab === "Evidence & Approvals" && <>
      {(work.executionWorkflow?.stages || []).map((stage) => <article className={box} key={stage.id}><h3 className="font-bold text-sm">{stage.order+1}. {stage.name} · {stage.status.replaceAll("_"," ")}</h3><p className="text-xs">{stage.required ? "Required" : "Optional"} · {stage.evidenceRequired ? "Evidence required" : "Evidence optional"} · {stage.approvalRequired ? "Admin approval required" : "No approval required"}</p><p className="text-xs whitespace-pre-wrap">{stage.instructions}</p>{stage.reviewNote && <p className="text-xs text-warning">{stage.reviewNote}</p>}{assignment("STAGE",stage.id)}<div className="flex flex-wrap gap-2">{["PENDING","CHANGES_REQUESTED"].includes(stage.status) && <button className={button} onClick={() => void run(() => api.updateExecutionStage(work.id,stage.id,"START"))}>Start stage</button>}{stage.status === "IN_PROGRESS" && <button className={button} onClick={() => void run(() => api.updateExecutionStage(work.id,stage.id,"SUBMIT"))}>Submit stage</button>}{admin && stage.status === "PENDING_APPROVAL" && <><button className={button} onClick={() => void run(() => api.updateExecutionStage(work.id,stage.id,"APPROVE"))}>Approve</button><EntryForm fields={[{name:"note",label:"Changes required",required:true}]} label="Request changes" busy={busy} submit={(data) => run(() => api.updateExecutionStage(work.id,stage.id,"REQUEST_CHANGES",String(data.note)))} /></>}</div>{stage.key === "printing_design_preparation" && <details><summary className="text-xs">Upload work design revision</summary>{upload("STAGE",stage.id,(fileIds) => api.addDesignRevision(work.id,{fileIds}))}</details>}{upload("STAGE",stage.id,(fileIds) => api.addStageEvidence(work.id,stage.id,fileIds))}{stage.evidence?.map((evidence) => <button key={evidence.fileAssetId} className={button} onClick={() => void run(() => download(evidence.fileAssetId))}>Private evidence · {evidence.uploadedByName} · {formatDateTime(evidence.uploadedAt)}</button>)}</article>)}
      {work.designRevisions?.map((revision) => <article className={box} key={revision.id}><h3 className="text-sm font-bold">Design revision {revision.revision} · {work.printingItems?.find((item) => item.id === revision.printingItemId)?.productName || "Work design"} · {revision.approvalStatus}</h3>{revision.fileAssetIds.map((fileId) => <button key={fileId} className={button} onClick={() => void run(() => download(fileId))}>Download design</button>)}<p className="text-xs">{revision.approvalReference} {revision.approvalRemarks} {formatDate(revision.approvalDate || "")}</p>{revision.approvalStatus === "PENDING_CLIENT_APPROVAL" && <EntryForm fields={[{name:"approvalReference",label:"Client decision reference",required:true},{name:"approvalRemarks",label:"Approval remarks"},{name:"approvalDate",label:"Client approval date",type:"date"}]} label="Record client approval" busy={busy} submit={(data) => run(() => api.decideDesignRevision(work.id,revision.id,{...data,approvalStatus:"CLIENT_APPROVED"}))} />}{revision.approvalStatus === "PENDING_CLIENT_APPROVAL" && <button className={button} onClick={() => void run(() => api.decideDesignRevision(work.id,revision.id,{approvalStatus:"CLIENT_REJECTED",approvalRemarks:"Client requested a new revision"}))}>Record client rejection</button>}</article>)}
      {work.displayLocations?.flatMap((location) => (location.installationEvidence || []).map((evidence) => <article className={box} key={evidence.id}><p className="text-sm">{location.locationName} · {evidence.type} · {evidence.reviewStatus}</p><p className="text-xs">{evidence.uploadedByName} · {formatDateTime(evidence.uploadedAt)} · {evidence.verificationNote}</p><button className={button} onClick={() => void run(() => download(evidence.fileAssetId))}>Download private evidence</button>{admin && evidence.reviewStatus === "PENDING" && <><button className={button} onClick={() => void run(() => api.reviewDisplayEvidence(work.id,location.id,evidence.id,{decision:"VERIFY"}))}>Verify</button><button className={button} onClick={() => void run(() => api.reviewDisplayEvidence(work.id,location.id,evidence.id,{decision:"REJECT",note:"Replacement proof required"}))}>Reject</button></>}</article>))}
    </>}
    {tab === "Activity History" && [...(work.executionWorkflow?.history || [])].reverse().map((event,index) => <div className="border-b border-border py-2 text-xs" key={index}><b>{event.action.replaceAll("_"," ")}</b> · {event.actorName} · {formatDateTime(event.at)}<p>{event.note}</p></div>)}
    </fieldset>{locked && <p className="text-xs text-muted">Execution is locked while this work is under final review or completed.</p>}
  </section>;
}
