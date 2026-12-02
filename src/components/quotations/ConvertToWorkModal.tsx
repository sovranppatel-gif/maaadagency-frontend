"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Workflow } from "lucide-react";
import { Modal } from "@/components/master-admin/ui/Modal";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { getProjects } from "@/lib/api/projects";
import { formatEmployeeOptionLabel, sortEmployeesForAssignment } from "@/lib/api/employees";
import { useDirectory } from "@/lib/directory";
import { convertQuotationToWork, formatPaise, type Quotation } from "@/lib/api/quotations";
import type { EmployeeDepartment, Priority, Project, Work } from "@/lib/types";

const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const departments: EmployeeDepartment[] = [
  "Graphic Design",
  "Production",
  "Installation",
  "Sales",
  "Accounts",
  "Administration",
  "Other",
];

function defaultDeadline() {
  const d = new Date(Date.now() + 7 * 86400_000);
  return d.toISOString().slice(0, 10);
}

const inputClass =
  "mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent";

export function ConvertToWorkModal({
  open,
  onClose,
  quotation,
  onConverted,
}: {
  open: boolean;
  onClose: () => void;
  quotation: Quotation;
  onConverted: (result: { work: Work; quotation: Quotation; workRoute: string }) => void;
}) {
  const { employees } = useDirectory();
  const { push } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    if (!open || !quotation.clientId) return;
    let active = true;
    getProjects()
      .then((rows) => {
        if (active) setProjects(rows);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [open, quotation.clientId]);

  const defaultServices = quotation.lineItems.map((item) => item.serviceName).filter(Boolean).join(", ");
  const defaultScope = quotation.lineItems
    .map((item) => `${item.serviceName}${item.description ? `: ${item.description}` : ""}`)
    .join("\n");
  const clientProjects = projects.filter((p) => p.clientId === quotation.clientId);
  const activeEmployees = employees.filter((e) => e.isActive !== false);

  const [title, setTitle] = useState(
    `${quotation.clientDetails.company || quotation.clientDetails.name} — ${defaultServices.slice(0, 80) || "Work Order"}`
  );
  const [service, setService] = useState(defaultServices.slice(0, 150) || "General Service");
  const [employeeId, setEmployeeId] = useState("");
  const [teamDepartment, setTeamDepartment] = useState<string>("");
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [scope, setScope] = useState(defaultScope);
  const [deliverables, setDeliverables] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    if (!title.trim() || !deadline) {
      setError("Work order title and target deadline are required.");
      return;
    }

    if (!keyRef.current) keyRef.current = crypto.randomUUID();
    setSubmitting(true);
    try {
      const result = await convertQuotationToWork(
        quotation.id,
        {
          title: title.trim(),
          service: service.trim() || defaultServices || "Agency Service",
          scope: scope.trim(),
          deliverables: deliverables.trim(),
          description: scope.trim(),
          priority,
          startDate: startDate || undefined,
          deadline,
          employeeId: employeeId || undefined,
          projectId: projectId || undefined,
          teamDepartment: teamDepartment || undefined,
          notes: notes.trim() || undefined,
        },
        keyRef.current
      );
      keyRef.current = null;
      push({
        kind: "success",
        title: `Work Order ${result.work.code ?? ""} created`,
        description: `Converted ${quotation.quotationNumber} v${quotation.version}. Lead Sales ownership preserved.`,
      });
      onConverted(result);
      onClose();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not convert quotation to Work Order.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Convert Accepted Quotation to Work Order"
      description="Assign execution independently without overwriting Lead Sales ownership."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-card border border-border bg-surface-2/60 p-3.5 text-xs sm:grid-cols-4">
          <div>
            <p className="label-caps text-[10px]">Quotation</p>
            <p className="mt-1 font-bold text-fg">{quotation.quotationNumber} v{quotation.version}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Client</p>
            <p className="mt-1 truncate font-bold text-fg">{quotation.clientDetails.company || quotation.clientDetails.name}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Lead Ref</p>
            <p className="mt-1 font-num font-bold text-fg">{quotation.leadCode || "Direct Client"}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Accepted Value</p>
            <p className="mt-1 font-num font-bold text-success">{formatPaise(quotation.totals.grandTotalPaise)}</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Work Order Title *
            <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          </label>

          <label className="text-xs font-semibold text-muted">
            Services Summary
            <input maxLength={150} value={service} onChange={(e) => setService(e.target.value)} className={inputClass} />
          </label>

          <label className="text-xs font-semibold text-muted">
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={inputClass}>
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-muted">
            Execution Employee
            <select
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                const emp = activeEmployees.find((item) => item.id === e.target.value);
                if (emp?.department && !teamDepartment) setTeamDepartment(emp.department);
              }}
              className={inputClass}
            >
              <option value="">Leave Unassigned (Assign later)</option>
              {sortEmployeesForAssignment(activeEmployees).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {formatEmployeeOptionLabel(emp)}
                </option>
              ))}
            </select>
            {(() => {
              const chosen = activeEmployees.find((e) => e.id === employeeId);
              if (!chosen || !chosen.loginStatus || chosen.loginStatus === "ACTIVE") return null;
              return (
                <p className="mt-1.5 rounded-control border border-warning/30 bg-warning-soft px-2.5 py-1.5 text-[11px] font-medium text-warning">
                  Selected profile ({chosen.code ?? chosen.name}) has no active portal login. If they sign in under another profile, they will not see this Work Order.
                </p>
              );
            })()}
          </label>

          <label className="text-xs font-semibold text-muted">
            Execution Team / Department
            <select value={teamDepartment} onChange={(e) => setTeamDepartment(e.target.value)} className={inputClass}>
              <option value="">Select department…</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-muted">
            Start Date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
          </label>

          <label className="text-xs font-semibold text-muted">
            Target Deadline *
            <input required type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputClass} />
          </label>

          {clientProjects.length > 0 && (
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Associate with Existing Client Project (optional)
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClass}>
                <option value="">No project association</option>
                {clientProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} ({project.status})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="block text-xs font-semibold text-muted">
          Scope &amp; Line Item Summary
          <textarea rows={3} maxLength={5000} value={scope} onChange={(e) => setScope(e.target.value)} className={inputClass} />
        </label>

        <label className="block text-xs font-semibold text-muted">
          Deliverables &amp; Handover Notes
          <textarea rows={2} maxLength={5000} value={deliverables} onChange={(e) => setDeliverables(e.target.value)} placeholder="Expected outputs, print files, installation specs..." className={inputClass} />
        </label>

        <label className="block text-xs font-semibold text-muted">
          Internal Execution Instructions
          <textarea rows={2} maxLength={3000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Special scheduling or customer constraints..." className={inputClass} />
        </label>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-control border border-border bg-surface px-4 py-2 text-sm font-bold text-fg hover:bg-surface-2"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-control bg-accent px-5 py-2 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Workflow className="h-4 w-4" aria-hidden />}
            Confirm &amp; Create Work Order
          </button>
        </div>
      </form>
    </Modal>
  );
}
