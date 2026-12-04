"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Workflow } from "lucide-react";
import { Modal } from "@/components/master-admin/ui/Modal";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { getProjects } from "@/lib/api/projects";
import { formatEmployeeOptionLabel, sortEmployeesForAssignment } from "@/lib/api/employees";
import { useDirectory } from "@/lib/directory";
import {
  convertQuotationToWork,
  formatPaise,
  verifyCustomerDecision,
  type Quotation,
  type QuotationVersion,
} from "@/lib/api/quotations";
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
  acceptedVersion,
  onConverted,
}: {
  open: boolean;
  onClose: () => void;
  quotation: Quotation;
  acceptedVersion?: QuotationVersion;
  onConverted: (result: { work: Work; quotation: Quotation; workRoute: string }) => void;
}) {
  const { employees, refresh: refreshDirectory } = useDirectory();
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

  const accepted = acceptedVersion ?? quotation;
  const expectedAdvanceUnit =
    accepted.advancePaymentType === "PERCENTAGE"
      ? "BASIS_POINTS"
      : accepted.advancePaymentType === "FIXED_INR"
        ? "PAISE"
        : undefined;
  const legacyAdvanceNeedsReview = Boolean(
    accepted.advancePaymentType !== "NONE" &&
    Number(accepted.advancePaymentValue || 0) > 0 &&
    accepted.advancePaymentValueUnit !== expectedAdvanceUnit
  );
  const defaultServices = accepted.lineItems.map((item) => item.serviceName).filter(Boolean).join(", ");
  const defaultScope = accepted.lineItems
    .map((item) => `${item.serviceName}${item.description ? `: ${item.description}` : ""}`)
    .join("\n");
  const clientProjects = projects.filter((p) => p.clientId === quotation.clientId);
  const activeEmployees = employees.filter((e) => e.isActive !== false);

  const [title, setTitle] = useState(
    accepted.title?.trim()
      ? `${quotation.clientDetails.company || quotation.clientDetails.name} — ${accepted.title.trim().slice(0, 80)}`
      : `${quotation.clientDetails.company || quotation.clientDetails.name} — ${defaultServices.slice(0, 80) || "Work Order"}`
  );
  const [service, setService] = useState(defaultServices.slice(0, 150) || "General Service");
  const [employeeId, setEmployeeId] = useState("");
  const [teamDepartment, setTeamDepartment] = useState<string>("");
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [estimatedTimeline, setEstimatedTimeline] = useState(accepted.estimatedTimeline || "");
  const [scope, setScope] = useState(accepted.scopeOfWork || defaultScope);
  const [deliverables, setDeliverables] = useState(accepted.deliverables || "");
  const [notes, setNotes] = useState("");
  const [legacyAdvanceRupees, setLegacyAdvanceRupees] = useState("");
  const [legacyAdvanceReviewNote, setLegacyAdvanceReviewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<string | null>(null);
  const verificationKeyRef = useRef<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    if (!title.trim() || !deadline) {
      setError("Work order title and target deadline are required.");
      return;
    }
    if (!employeeId) {
      setError("Please select an active Execution Employee before creating the Work Order.");
      return;
    }
    if (startDate && deadline < startDate) {
      setError("Target deadline cannot be earlier than the start date.");
      return;
    }
    const legacyAdvanceDuePaise = Math.round(Number(legacyAdvanceRupees) * 100);
    if (
      legacyAdvanceNeedsReview &&
      (!legacyAdvanceRupees.trim() ||
        !Number.isSafeInteger(legacyAdvanceDuePaise) ||
        legacyAdvanceDuePaise < 0 ||
        legacyAdvanceDuePaise > accepted.totals.grandTotalPaise ||
        legacyAdvanceReviewNote.trim().length < 3)
    ) {
      setError("Enter a reviewed legacy advance amount within the accepted total and explain the unit interpretation.");
      return;
    }

    setSubmitting(true);
    try {
      if (accepted.customerDecisionVerificationStatus !== "VERIFIED") {
        verificationKeyRef.current ??= crypto.randomUUID();
        await verifyCustomerDecision(
          quotation.id,
          { version: accepted.version, note: "Acceptance verified during work assignment" },
          verificationKeyRef.current
        );
      }
      keyRef.current ??= crypto.randomUUID();
      const result = await convertQuotationToWork(
        quotation.id,
        {
          version: accepted.version,
          title: title.trim(),
          service: service.trim() || defaultServices || "Agency Service",
          scope: scope.trim(),
          deliverables: deliverables.trim(),
          estimatedTimeline: estimatedTimeline.trim(),
          description: scope.trim(),
          priority,
          startDate: startDate || undefined,
          deadline,
          employeeId,
          projectId: projectId || undefined,
          teamDepartment: teamDepartment || undefined,
          notes: notes.trim() || undefined,
          ...(legacyAdvanceNeedsReview
            ? {
                legacyAdvanceDuePaise,
                legacyAdvanceReviewNote: legacyAdvanceReviewNote.trim(),
              }
            : {}),
        },
        keyRef.current
      );
      keyRef.current = null;
      verificationKeyRef.current = null;
      refreshDirectory();
      push({
        kind: "success",
        title: `Work Order ${result.work.code ?? ""} created and assigned`,
        description: `Converted ${quotation.quotationNumber} v${accepted.version}. Lead Sales ownership preserved.`,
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
      title="Assign Work Order from Quotation"
      description="Create and assign a Work Order using accepted quotation scope while keeping Lead Sales ownership separate."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-card border border-border bg-surface-2/60 p-3.5 text-xs sm:grid-cols-5">
          <div>
            <p className="label-caps text-[10px]">Quotation</p>
            <p className="mt-1 font-bold text-fg">{quotation.quotationNumber} v{accepted.version}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Customer</p>
            <p className="mt-1 truncate font-bold text-fg">{quotation.clientDetails.company || quotation.clientDetails.name}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Lead Ref</p>
            <p className="mt-1 font-num font-bold text-fg">{quotation.leadCode || "Direct Client"}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Est. Timeline</p>
            <p className="mt-1 truncate font-semibold text-fg">{accepted.estimatedTimeline || "As quoted"}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Accepted Value</p>
            <p className="mt-1 font-num font-bold text-success">{formatPaise(accepted.totals.grandTotalPaise)}</p>
          </div>
        </div>
        <p className="rounded-control border border-success/25 bg-success-soft/40 px-3 py-2 text-xs text-success">
          Customer accepted v{accepted.version}
          {accepted.customerDecision?.decidedAt ? ` on ${new Date(accepted.customerDecision.decidedAt).toLocaleDateString()}` : ""}
          {accepted.customerDecision?.evidenceType ? ` via ${accepted.customerDecision.evidenceType.replaceAll("_", " ")}` : ""}.
          {accepted.customerDecisionVerificationStatus !== "VERIFIED" ? " Master Admin verification will be completed when you assign this work." : " Acceptance is verified."}
        </p>

        {legacyAdvanceNeedsReview && (
          <div className="grid gap-3 rounded-card border border-warning/30 bg-warning-soft/40 p-3 sm:grid-cols-2">
            <p className="text-xs text-warning sm:col-span-2">
              This accepted quotation has an advance value without a valid unit. It will not be reinterpreted automatically; confirm the amount for this conversion only.
            </p>
            <label className="text-xs font-semibold text-muted">
              Reviewed advance amount (INR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={legacyAdvanceRupees}
                onChange={(event) => setLegacyAdvanceRupees(event.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Review note
              <input
                type="text"
                minLength={3}
                maxLength={1000}
                value={legacyAdvanceReviewNote}
                onChange={(event) => setLegacyAdvanceReviewNote(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>
        )}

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
            Execution Employee *
            <select
              required
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                const emp = activeEmployees.find((item) => item.id === e.target.value);
                if (emp?.department && !teamDepartment) setTeamDepartment(emp.department);
              }}
              className={inputClass}
            >
              <option value="">Select active execution employee…</option>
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

          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Estimated Timeline
            <input
              maxLength={300}
              value={estimatedTimeline}
              onChange={(e) => setEstimatedTimeline(e.target.value)}
              placeholder="e.g. 2–3 weeks from confirmation"
              className={inputClass}
            />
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
            {submitting ? "Confirming & Assigning…" : "Confirm Acceptance & Assign Work"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
