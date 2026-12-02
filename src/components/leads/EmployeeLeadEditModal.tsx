"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/master-admin/ui/Modal";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { updateLead, type EmployeeLeadUpdateInput } from "@/lib/api/leads";
import { ApiError } from "@/lib/http";
import type { Lead } from "@/lib/types";

const inputClass =
  "mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

export function EmployeeLeadEditModal({
  open,
  lead,
  onClose,
  onSaved,
}: {
  open: boolean;
  lead: Lead;
  onClose: () => void;
  onSaved: (updated: Lead) => void;
}) {
  const { push } = useToast();
  const [company, setCompany] = useState(lead.company ?? "");
  const [contactPersonName, setContactPersonName] = useState(lead.contactPersonName ?? "");
  const [alternatePhone, setAlternatePhone] = useState(lead.alternatePhone ?? "");
  const [email, setEmail] = useState(lead.email ?? "");
  const [service, setService] = useState(lead.service ?? "");
  const [requirement, setRequirement] = useState(lead.requirement ?? "");
  const [description, setDescription] = useState(lead.description ?? "");
  const [quantitySizeDimensions, setQuantitySizeDimensions] = useState(lead.quantitySizeDimensions ?? "");
  const [locationAddress, setLocationAddress] = useState(lead.locationAddress ?? "");
  const [preferredContactTime, setPreferredContactTime] = useState(lead.preferredContactTime ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submitLock = useRef(false);

  function buildChangedPayload(): EmployeeLeadUpdateInput | null {
    const next: EmployeeLeadUpdateInput = {};
    const cmp = (val: string, prev?: string) => val.trim() !== (prev ?? "").trim();

    if (cmp(company, lead.company)) next.company = company.trim();
    if (cmp(contactPersonName, lead.contactPersonName)) next.contactPersonName = contactPersonName.trim();
    if (cmp(alternatePhone, lead.alternatePhone)) next.alternatePhone = alternatePhone.trim();
    if (cmp(email, lead.email)) next.email = email.trim();
    if (cmp(service, lead.service)) next.service = service.trim();
    if (cmp(requirement, lead.requirement)) next.requirement = requirement.trim();
    if (cmp(description, lead.description)) next.description = description.trim();
    if (cmp(quantitySizeDimensions, lead.quantitySizeDimensions)) {
      next.quantitySizeDimensions = quantitySizeDimensions.trim();
    }
    if (cmp(locationAddress, lead.locationAddress)) next.locationAddress = locationAddress.trim();
    if (cmp(preferredContactTime, lead.preferredContactTime)) {
      next.preferredContactTime = preferredContactTime.trim();
    }
    if (cmp(notes, lead.notes)) next.notes = notes.trim();

    return Object.keys(next).length > 0 ? next : null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    setError("");

    if (!service.trim()) {
      setError("Required service cannot be empty.");
      return;
    }
    if (!requirement.trim()) {
      setError("Requirement title cannot be empty.");
      return;
    }
    if (alternatePhone.trim() && alternatePhone.replace(/\D/g, "").length < 6) {
      setError("Alternate phone must contain at least 6 digits.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    const payload = buildChangedPayload();
    if (!payload) {
      onClose();
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    try {
      const updated = await updateLead(lead.id, payload);
      push({ kind: "success", title: "Lead updated", description: `${updated.code ?? "Lead"} details saved.` });
      onSaved(updated);
      onClose();
    } catch (reason: unknown) {
      if (reason instanceof ApiError && reason.status === 404) {
        setError("This lead was not found or has been reassigned to another employee.");
      } else if (reason instanceof ApiError && reason.details && Array.isArray(reason.details)) {
        const msg = reason.details
          .map((d: { field?: string; message?: string }) => [d.field, d.message].filter(Boolean).join(": "))
          .filter(Boolean)
          .join("; ");
        setError(msg || reason.message);
      } else {
        setError(reason instanceof Error ? reason.message : "Could not save lead details.");
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={`Edit Details · ${lead.code ?? lead.clientName}`}
      description="Only customer contact and requirement details editable by assigned employees can be changed here."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-control border border-border bg-surface-2/60 p-3 text-xs text-muted">
          Primary customer name (<span className="font-semibold text-fg">{lead.clientName}</span>) and primary mobile (
          <span className="font-semibold text-fg">{lead.phone}</span>) are managed centrally by Admin.
        </div>

        {error && (
          <p role="alert" className="rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted">
            Company / Business Name
            <input maxLength={160} value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Contact Person Name
            <input maxLength={120} value={contactPersonName} onChange={(e) => setContactPersonName(e.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Alternate Mobile Number
            <input maxLength={30} value={alternatePhone} onChange={(e) => setAlternatePhone(e.target.value)} placeholder="Optional" className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Email Address
            <input type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional" className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Required Service *
            <input required maxLength={120} value={service} onChange={(e) => setService(e.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Quantity / Size / Dimensions
            <input maxLength={300} value={quantitySizeDimensions} onChange={(e) => setQuantitySizeDimensions(e.target.value)} placeholder="Optional specs" className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Location / Address
            <input maxLength={500} value={locationAddress} onChange={(e) => setLocationAddress(e.target.value)} placeholder="Site or office address" className={inputClass} />
          </label>
          <label className="text-xs font-semibold text-muted">
            Preferred Contact Time
            <input maxLength={120} value={preferredContactTime} onChange={(e) => setPreferredContactTime(e.target.value)} placeholder="e.g. 11 AM - 2 PM" className={inputClass} />
          </label>
        </div>

        <label className="block text-xs font-semibold text-muted">
          Requirement Summary *
          <input required maxLength={5000} value={requirement} onChange={(e) => setRequirement(e.target.value)} className={inputClass} />
        </label>

        <label className="block text-xs font-semibold text-muted">
          Detailed Description
          <textarea rows={3} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>

        <label className="block text-xs font-semibold text-muted">
          Notes
          <textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </label>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-control border border-border bg-surface px-4 py-2 text-sm font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}
