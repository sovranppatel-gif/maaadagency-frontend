"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save, Send } from "lucide-react";
import { getClients } from "@/lib/api/clients";
import { getEmployees } from "@/lib/api/employees";
import { getLeads } from "@/lib/api/leads";
import {
  createQuotation,
  getQuotationCatalog,
  submitQuotation,
  updateQuotationDraft,
  type Quotation,
  type QuotationCatalogService,
} from "@/lib/api/quotations";
import type { Client, Employee, Lead } from "@/lib/types";
import {
  buildQuotationDraftPayload,
  buildQuotationFormState,
  QuotationFormFields,
  type QuotationFormState,
} from "./QuotationFormFields";

export function QuotationEditor({
  audience,
  initialQuotation,
  initialLeadId,
  onSaved,
  onCancel,
}: {
  audience: "admin" | "employee";
  initialQuotation?: Quotation;
  initialLeadId?: string;
  onSaved?: (quote: Quotation) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const isEmployee = audience === "employee";
  const quotePath = isEmployee ? "/employee/quotations" : "/master-admin/quotations";

  const [loadingRefs, setLoadingRefs] = useState(!initialQuotation);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [services, setServices] = useState<QuotationCatalogService[]>([]);

  const [leadId, setLeadId] = useState(initialQuotation?.leadId ?? initialLeadId ?? "");
  const [clientId, setClientId] = useState(initialQuotation?.clientId ?? "");
  const [assignedSalesEmployeeId, setAssignedSalesEmployeeId] = useState(
    initialQuotation?.assignedSalesEmployeeId ?? ""
  );
  const [formState, setFormState] = useState<QuotationFormState>(() =>
    buildQuotationFormState({ initialQuotation })
  );

  const [savingMode, setSavingMode] = useState<"draft" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const createKeyRef = useRef<string | null>(null);
  const submitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadRefs = async () => {
      try {
        if (initialQuotation) {
          const catalog = await getQuotationCatalog();
          if (!active) return;
          setServices(catalog);
          setLoadingRefs(false);
          return;
        }
        const [catalog, loadedLeads, loadedClients, loadedEmployees] = await Promise.all([
          getQuotationCatalog(),
          getLeads().catch(() => [] as Lead[]),
          isEmployee ? Promise.resolve([] as Client[]) : getClients().catch(() => [] as Client[]),
          isEmployee ? Promise.resolve([] as Employee[]) : getEmployees().catch(() => [] as Employee[]),
        ]);
        if (!active) return;
        setServices(catalog);
        setLeads(loadedLeads);
        setClients(loadedClients);
        setEmployees(loadedEmployees);

        if (initialLeadId) {
          const matchedLead = loadedLeads.find((l) => l.id === initialLeadId || l.code === initialLeadId);
          if (matchedLead) {
            setLeadId(matchedLead.id);
            setClientId(matchedLead.clientId);
            if (!isEmployee && matchedLead.assignedEmployeeId) {
              setAssignedSalesEmployeeId(matchedLead.assignedEmployeeId);
            }
            setFormState((prev) =>
              buildQuotationFormState({
                defaultTitle: prev.title || `${matchedLead.requirement || matchedLead.service} Quotation`,
                defaultServiceName: matchedLead.service,
                defaultScope: prev.scopeOfWork || matchedLead.description || "",
                services: catalog,
              })
            );
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load quotation references.");
      } finally {
        if (active) setLoadingRefs(false);
      }
    };
    void loadRefs();
    return () => {
      active = false;
    };
  }, [initialQuotation, initialLeadId, isEmployee]);

  const selectedLead = useMemo(() => leads.find((item) => item.id === leadId), [leads, leadId]);

  function handleSelectLead(nextLeadId: string) {
    setLeadId(nextLeadId);
    const matched = leads.find((item) => item.id === nextLeadId);
    if (!matched) return;
    setClientId(matched.clientId);
    if (!isEmployee && matched.assignedEmployeeId) {
      setAssignedSalesEmployeeId(matched.assignedEmployeeId);
    }
    setFormState((prev) => ({
      ...prev,
      title: prev.title || `${matched.requirement || matched.service} Quotation`,
      scopeOfWork: prev.scopeOfWork || matched.description || "",
      lines:
        prev.lines.length === 1 && !prev.lines[0].serviceName
          ? [
              {
                ...prev.lines[0],
                serviceId:
                  services.find((s) => s.name.toLowerCase() === matched.service.toLowerCase())?.id ?? "",
                serviceName: matched.service,
              },
            ]
          : prev.lines,
    }));
  }

  async function saveQuotation(shouldSubmit: boolean) {
    setError("");
    setNotice("");
    if (!initialQuotation && !leadId && !clientId) {
      setError("Select an assigned lead" + (isEmployee ? "." : " or a client."));
      return;
    }

    const { payload, error: validationError } = buildQuotationDraftPayload(formState, {
      requireTitle: !initialQuotation || Boolean(formState.title.trim()),
    });
    if (!payload) {
      setError(validationError);
      return;
    }

    setSavingMode(shouldSubmit ? "submit" : "draft");
    try {
      let saved: Quotation;
      if (initialQuotation) {
        saved = await updateQuotationDraft(initialQuotation.id, payload);
      } else {
        if (!createKeyRef.current) createKeyRef.current = crypto.randomUUID();
        saved = await createQuotation(
          {
            ...payload,
            leadId: leadId || undefined,
            clientId: clientId || undefined,
            ...(isEmployee || !assignedSalesEmployeeId ? {} : { assignedSalesEmployeeId }),
          },
          createKeyRef.current
        );
        createKeyRef.current = null;
      }

      if (shouldSubmit && ["DRAFT", "REVISION_REQUESTED"].includes(saved.status)) {
        if (!submitKeyRef.current) submitKeyRef.current = crypto.randomUUID();
        saved = await submitQuotation(saved.id, submitKeyRef.current);
        submitKeyRef.current = null;
      }

      if (onSaved) {
        onSaved(saved);
        setNotice(
          saved.status === "PENDING_APPROVAL"
            ? `${saved.quotationNumber} saved cleanly.`
            : `Saved draft ${saved.quotationNumber}.`
        );
      } else {
        router.push(`${quotePath}/${saved.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the quotation.");
    } finally {
      setSavingMode(null);
    }
  }

  const isPendingApprovalAdminEdit =
    !isEmployee && initialQuotation?.status === "PENDING_APPROVAL";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void saveQuotation(false);
      }}
      className="space-y-5"
    >
      {!initialQuotation && !onCancel && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={quotePath}
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted transition-colors hover:text-fg"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to quotations
          </Link>
        </div>
      )}

      {!initialQuotation && !onCancel && (
        <section className="rounded-card border border-border bg-surface p-4 sm:p-5">
          <h2 className="text-sm font-extrabold text-fg">Lead &amp; client details</h2>
          {loadingRefs ? (
            <div className="mt-3 h-12 animate-pulse rounded-control bg-surface-2" />
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-semibold text-muted">
                Linked lead {isEmployee ? "*" : "(recommended)"}
                <select
                  value={leadId}
                  onChange={(e) => handleSelectLead(e.target.value)}
                  className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                >
                  <option value="">{isEmployee ? "Select assigned lead…" : "No lead / client-direct quote"}</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.code ? `${lead.code} · ` : ""}
                      {lead.company || lead.clientName} — {lead.requirement}
                    </option>
                  ))}
                </select>
              </label>

              {!isEmployee && (
                <label className="text-xs font-semibold text-muted">
                  Client *
                  <select
                    value={clientId}
                    disabled={Boolean(selectedLead)}
                    onChange={(e) => setClientId(e.target.value)}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:bg-surface-2"
                  >
                    <option value="">Select client…</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.company || client.name} ({client.phone})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {!isEmployee && (
                <label className="text-xs font-semibold text-muted">
                  Quotation sales owner
                  <select
                    value={assignedSalesEmployeeId}
                    onChange={(e) => setAssignedSalesEmployeeId(e.target.value)}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                  >
                    <option value="">Unassigned / default lead owner</option>
                    {employees
                      .filter((emp) => emp.isActive !== false)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.department || emp.role})
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          )}
        </section>
      )}

      <section className="rounded-card border border-border bg-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-fg">
              {initialQuotation
                ? isPendingApprovalAdminEdit
                  ? `Edit ${initialQuotation.quotationNumber} before Master Admin approval`
                  : `Edit ${initialQuotation.quotationNumber} (v${initialQuotation.version})`
                : "Quotation scope, pricing & commercial terms"}
            </h2>
            {isPendingApprovalAdminEdit && (
              <p className="mt-0.5 text-xs text-muted">
                Changes are recorded in the audit log while keeping the quotation pending explicit Master Admin approval.
              </p>
            )}
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
            >
              Cancel editing
            </button>
          )}
        </div>

        <QuotationFormFields
          value={formState}
          onChange={setFormState}
          services={services}
          isEmployee={isEmployee}
        />

        {error && (
          <p role="alert" className="mt-4 rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 rounded-control border border-success/30 bg-success-soft p-3 text-sm text-success">
            {notice}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          {!isPendingApprovalAdminEdit && (
            <button
              type="submit"
              disabled={savingMode !== null || loadingRefs}
              className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
            >
              {savingMode === "draft" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
              {initialQuotation ? "Save draft changes" : "Save draft"}
            </button>
          )}

          {isPendingApprovalAdminEdit ? (
            <button
              type="submit"
              disabled={savingMode !== null}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {savingMode !== null ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
              Save reviewed quotation
            </button>
          ) : (
            <button
              type="button"
              disabled={savingMode !== null || loadingRefs}
              onClick={() => void saveQuotation(true)}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {savingMode === "submit" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
              Save &amp; submit for approval
            </button>
          )}
        </div>
      </section>
    </form>
  );
}
