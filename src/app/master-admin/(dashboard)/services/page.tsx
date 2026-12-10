"use client";

import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Power, Save, X } from "lucide-react";
import { Card } from "@/components/master-admin/ui/Card";
import { Modal } from "@/components/master-admin/ui/Modal";
import { ConfirmDialog } from "@/components/master-admin/ui/ConfirmDialog";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { getServices, toggleServiceStatus, createService, deleteService, updateService } from "@/lib/api/services";
import { createExecutionTemplate, getExecutionTemplates, updateExecutionTemplate, type ExecutionWorkflowTemplate } from "@/lib/api/executionWorkflows";
import { getIcon } from "@/lib/icon-map";
import { useLiveRefreshKey } from "@/lib/live-sync";
import type { ServiceItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServiceItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [serviceTemplateId, setServiceTemplateId] = useState("");
  const [templates, setTemplates] = useState<ExecutionWorkflowTemplate[]>([]);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ExecutionWorkflowTemplate | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [templateType, setTemplateType] = useState<ExecutionWorkflowTemplate["workflowType"]>("PRINTING");
  const [templateStages, setTemplateStages] = useState<ExecutionWorkflowTemplate["stages"]>([]);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const { push } = useToast();
  const liveKey = useLiveRefreshKey(["services", "works"]);

  useEffect(() => {
    Promise.all([getServices(), getExecutionTemplates(false)])
      .then(([serviceRows, templateRows]) => {
        setServices(serviceRows);
        setTemplates(templateRows);
      })
      .catch((error) => {
        push({ kind: "error", title: "Could not load services and workflows", description: error instanceof Error ? error.message : "Please try again." });
      });
  }, [push, liveKey]);

  async function handleToggle(id: string) {
    const updated = await toggleServiceStatus(id);
    if (updated) {
      setServices((prev) => prev.map((s) => (s.id === id ? updated : s)));
      push({ kind: "success", title: `Service ${updated.status === "Active" ? "enabled" : "disabled"}` });
    }
  }

  async function handleCreate() {
    if (!name.trim()) return;
    const svc = await createService({ name, description, workflowTemplateId: serviceTemplateId });
    setServices((prev) => [...prev, svc]);
    push({ kind: "success", title: "Service added", description: name });
    setName("");
    setDescription("");
    setServiceTemplateId("");
    setAddOpen(false);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteService(deleteTarget.id);
    setServices((prev) => prev.filter((s) => s.id !== deleteTarget.id));
    push({ kind: "success", title: "Service deleted" });
  }

  async function handleWorkflowMapping(service: ServiceItem, workflowTemplateId: string) {
    try {
      await updateService(service.id, { workflowTemplateId });
      const selected = templates.find((template) => template.id === workflowTemplateId);
      setServices((previous) => previous.map((item) => item.id === service.id
        ? { ...item, workflowTemplateId, workflowTemplateName: selected?.name || "", workflowType: selected?.workflowType || "GENERAL" }
        : item));
      push({ kind: "success", title: "Service workflow mapping saved" });
    } catch (error) {
      push({ kind: "error", title: "Could not update workflow mapping", description: error instanceof Error ? error.message : "Please try again." });
    }
  }

  function openTemplateEditor(template?: ExecutionWorkflowTemplate) {
    setEditingTemplate(template || null);
    setTemplateName(template?.name || "");
    setTemplateDescription(template?.description || "");
    setTemplateType(template?.workflowType || "PRINTING");
    setTemplateStages(template?.stages.map((stage) => ({ ...stage })) || []);
    setTemplateEditorOpen(true);
  }

  async function saveTemplate() {
    if (!templateName.trim()) return;
    setSavingTemplate(true);
    try {
      const stages = templateStages.map((stage, index) => ({ key:stage.key, name:stage.name, instructions:stage.instructions, required:stage.required, evidenceRequired:stage.evidenceRequired, approvalRequired:stage.approvalRequired, dependsOn:stage.dependsOn, order:index }));
      const payload = { name: templateName.trim(), description: templateDescription.trim(), workflowType: templateType, stages };
      const saved = editingTemplate
        ? await updateExecutionTemplate(editingTemplate.id, payload)
        : await createExecutionTemplate(payload);
      setTemplates((previous) => editingTemplate
        ? previous.map((template) => template.id === saved.id ? saved : template)
        : [...previous, saved]);
      setTemplateEditorOpen(false);
      push({ kind: "success", title: editingTemplate ? "Workflow template updated" : "Workflow template created" });
    } catch (error) {
      push({ kind: "error", title: "Could not save workflow template", description: error instanceof Error ? error.message : "Please try again." });
    } finally {
      setSavingTemplate(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-black/8 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-neutral-900">Execution Workflow Templates</h2>
            <p className="mt-1 text-xs text-neutral-500">Configure printing/display stages and map them to services. Existing Work Orders keep their saved workflow snapshot.</p>
          </div>
          <button type="button" onClick={() => openTemplateEditor()} className="flex items-center gap-2 rounded-xl bg-brand-red px-3 py-2 text-xs font-bold text-white">
            <Plus className="h-4 w-4" /> New Template
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {templates.map((template) => (
            <button key={template.id} type="button" onClick={() => openTemplateEditor(template)} className="rounded-xl border border-black/8 px-3 py-2 text-left hover:bg-neutral-50">
              <span className="block text-xs font-bold text-neutral-800">{template.name}</span>
              <span className="text-[10px] text-neutral-500">{template.workflowType.replaceAll("_", " ")} · v{template.version} · {template.stages.length} stages</span>
            </button>
          ))}
        </div>
      </section>

      <div className="flex items-center justify-between">
        <p className="text-sm text-neutral-500">{services.length} services · {services.filter((s) => s.status === "Active").length} active</p>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02]"
        >
          <Plus className="h-4 w-4" />
          Add Service
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {services.map((s) => {
          const Icon = getIcon(s.icon);
          return (
            <Card key={s.id} className={cn("relative", s.status === "Disabled" && "opacity-60")}>
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-gray text-brand-red">
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                    s.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-neutral-100 text-neutral-500"
                  )}
                >
                  {s.status}
                </span>
              </div>
              <p className="mt-3 text-sm font-bold text-neutral-900">{s.name}</p>
              <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{s.description}</p>
              <p className="mt-3 text-xs font-semibold text-neutral-400">{s.leadsCount} leads generated</p>
              <label className="mt-3 block text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                Execution workflow
                <select
                  value={s.workflowTemplateId || ""}
                  onChange={(event) => void handleWorkflowMapping(s, event.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-white px-2.5 py-2 text-xs font-medium normal-case text-neutral-800"
                >
                  <option value="">General workflow</option>
                  {templates.filter((template) => template.isActive).map((template) => (
                    <option key={template.id} value={template.id}>{template.name} · {template.workflowType.replaceAll("_", " ")}</option>
                  ))}
                </select>
              </label>
              <div className="mt-4 flex items-center gap-1.5 border-t border-black/6 pt-3">
                <button
                  type="button"
                  onClick={() => handleToggle(s.id)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold text-neutral-500 hover:bg-neutral-100"
                >
                  <Power className="h-3.5 w-3.5" />
                  {s.status === "Active" ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => push({ kind: "info", title: "Service editing", description: "Use the workflow selector to map this service. Other service fields are unchanged here." })}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold text-neutral-500 hover:bg-neutral-100"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(s)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold text-brand-red hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Service" size="sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-neutral-500">Service Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Packaging Design"
              className="w-full rounded-xl border border-black/10 px-4 py-2.5 text-sm outline-none focus:border-brand-red focus:ring-2 focus:ring-brand-red/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-neutral-500">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Short description shown to clients"
              className="w-full resize-none rounded-xl border border-black/10 px-4 py-2.5 text-sm outline-none focus:border-brand-red focus:ring-2 focus:ring-brand-red/20"
            />
          </div>
          <label className="block text-xs font-bold">Execution Workflow<select value={serviceTemplateId} onChange={(event) => setServiceTemplateId(event.target.value)} className="mt-2 w-full rounded-xl border border-black/10 bg-white p-3"><option value="">General workflow</option>{templates.filter((template) => template.isActive).map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border border-black/10 px-5 py-2.5 text-sm font-bold text-neutral-700 hover:bg-neutral-50">
              Cancel
            </button>
            <button type="button" onClick={handleCreate} disabled={!name.trim()} className="rounded-xl bg-brand-red px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">
              Add Service
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={templateEditorOpen} onClose={() => setTemplateEditorOpen(false)} title={editingTemplate ? "Edit Execution Workflow" : "Create Execution Workflow"} size="lg">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-neutral-500">Template name
              <input value={templateName} onChange={(event) => setTemplateName(event.target.value)} maxLength={160} className="mt-1 w-full rounded-xl border border-black/10 px-3 py-2 text-sm text-neutral-800" />
            </label>
            <label className="text-xs font-semibold text-neutral-500">Workflow type
              <select value={templateType} onChange={(event) => setTemplateType(event.target.value as ExecutionWorkflowTemplate["workflowType"])} className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-neutral-800">
                <option value="PRINTING">Printing</option>
                <option value="DISPLAY">Outdoor display</option>
                <option value="PRINTING_AND_DISPLAY">Printing and display</option>
                <option value="GENERAL">General</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-neutral-500 sm:col-span-2">Description
              <textarea value={templateDescription} onChange={(event) => setTemplateDescription(event.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-xl border border-black/10 px-3 py-2 text-sm text-neutral-800" />
            </label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-neutral-800">Stages</h3>
              <button type="button" onClick={() => setTemplateStages((previous) => [...previous, {
                key: `${templateType === "DISPLAY" ? "display" : "printing"}_stage_${previous.length + 1}`,
                name: "",
                order: previous.length,
                instructions: "",
                required: true,
                evidenceRequired: false,
                approvalRequired: false,
                dependsOn: [],
              }])} className="text-xs font-bold text-brand-red">Add stage</button>
            </div>
            {templateStages.map((stage, index) => (
              <div key={stage.id || `${stage.key}-${index}`} className="grid gap-2 rounded-xl border border-black/8 p-3 sm:grid-cols-2">
                <input aria-label="Stage key" value={stage.key} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, key: event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "_") } : item))} placeholder="stage-key" className="rounded-lg border border-black/10 px-2.5 py-2 text-xs" />
                <input aria-label="Stage name" value={stage.name} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, name: event.target.value } : item))} placeholder="Stage name" className="rounded-lg border border-black/10 px-2.5 py-2 text-xs" />
                <input aria-label="Prerequisite stage keys" value={stage.dependsOn.join(", ")} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, dependsOn:event.target.value.split(",").map((key) => key.trim()).filter(Boolean) } : item))} placeholder="Prerequisite stage keys, separated by commas" className="rounded-lg border border-black/10 px-2.5 py-2 text-xs sm:col-span-2" />
                <textarea aria-label="Stage instructions" value={stage.instructions || ""} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, instructions: event.target.value } : item))} placeholder="Instructions" rows={2} className="rounded-lg border border-black/10 px-2.5 py-2 text-xs sm:col-span-2" />
                <div className="flex flex-wrap gap-3 text-[11px] text-neutral-600 sm:col-span-2">
                  <label><input type="checkbox" checked={stage.required} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, required: event.target.checked } : item))} /> Required</label>
                  <label><input type="checkbox" checked={stage.evidenceRequired} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, evidenceRequired: event.target.checked } : item))} /> Evidence required</label>
                  <label><input type="checkbox" checked={stage.approvalRequired} onChange={(event) => setTemplateStages((previous) => previous.map((item, position) => position === index ? { ...item, approvalRequired: event.target.checked } : item))} /> Admin approval</label>
                  <button type="button" disabled={index === 0} onClick={() => setTemplateStages((previous) => { const next = [...previous]; [next[index-1], next[index]] = [next[index], next[index-1]]; return next; })}>Move up</button>
                  <button type="button" disabled={index === templateStages.length-1} onClick={() => setTemplateStages((previous) => { const next = [...previous]; [next[index+1], next[index]] = [next[index], next[index+1]]; return next; })}>Move down</button>
                  <button type="button" onClick={() => setTemplateStages((previous) => previous.filter((_, position) => position !== index))} className="ml-auto font-bold text-brand-red">Remove</button>
                </div>
              </div>
            ))}
            {templateType === "GENERAL" && <p className="text-xs text-neutral-500">General workflows use the existing Work lifecycle and cannot have custom stages.</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTemplateEditorOpen(false)} className="rounded-xl border border-black/10 px-4 py-2 text-xs font-bold text-neutral-700"><X className="mr-1 inline h-4 w-4" />Cancel</button>
            <button type="button" disabled={savingTemplate || !templateName.trim() || (templateType === "GENERAL" && templateStages.length > 0)} onClick={() => void saveTemplate()} className="rounded-xl bg-brand-red px-4 py-2 text-xs font-bold text-white disabled:opacity-40"><Save className="mr-1 inline h-4 w-4" />Save Template</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete this service?"
        description={`"${deleteTarget?.name}" will be permanently removed from your services list.`}
        confirmLabel="Delete Service"
      />
    </div>
  );
}
