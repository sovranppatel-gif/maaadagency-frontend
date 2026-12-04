"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/master-admin/ui/Modal";
import {
  formatPaise,
  recordCustomerDecision,
  type CustomerDecisionEvidenceType,
  type Quotation,
} from "@/lib/api/quotations";

const channels: Array<{ value: CustomerDecisionEvidenceType; label: string }> = [
  { value: "PHONE_CALL", label: "Phone Call" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "EMAIL", label: "Email" },
  { value: "IN_PERSON", label: "In-person" },
  { value: "OTHER", label: "Other" },
];

function todayDateInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function CustomerResponseModal({
  open,
  onClose,
  quotation,
  version,
  audience,
  decision,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  quotation: Quotation;
  version: number;
  audience: "admin" | "employee";
  decision: "ACCEPTED" | "REJECTED";
  onSaved: (updated: Quotation) => void;
}) {
  const [date, setDate] = useState(todayDateInput);
  const [channel, setChannel] = useState<CustomerDecisionEvidenceType>("PHONE_CALL");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const keyRef = useRef<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError("");
    keyRef.current ??= crypto.randomUUID();
    try {
      const updated = await recordCustomerDecision(
        quotation.id,
        {
          decision,
          version,
          evidenceType: channel,
          evidenceReference: evidenceReference.trim() || undefined,
          note: notes.trim() || undefined,
          decidedAt: date ? new Date(`${date}T12:00:00`).toISOString() : undefined,
        },
        keyRef.current
      );
      onSaved(updated);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record the customer response.");
    } finally {
      setWorking(false);
    }
  }

  const customerName = quotation.clientDetails.company || quotation.clientDetails.name;
  const acceptedAmount = quotation.versions.find((item) => item.version === version)?.totals.grandTotalPaise
    ?? quotation.totals.grandTotalPaise;

  return (
    <Modal
      open={open}
      onClose={working ? () => {} : onClose}
      title={decision === "ACCEPTED" ? "Record Customer Acceptance" : "Record Customer Rejection"}
      description="This response is recorded against the exact sent quotation version."
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 rounded-control border border-border bg-surface-2/60 p-3 text-xs sm:grid-cols-2">
          <div>
            <p className="label-caps text-[10px]">Customer</p>
            <p className="mt-1 font-bold text-fg">{customerName}</p>
          </div>
          <div>
            <p className="label-caps text-[10px]">Quotation version</p>
            <p className="mt-1 font-bold text-fg">{quotation.quotationNumber} v{version}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="label-caps text-[10px]">Accepted quotation amount</p>
            <p className="mt-1 font-num font-bold text-success">{formatPaise(acceptedAmount)}</p>
          </div>
        </div>

        {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-xs text-danger">{error}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted">
            Confirmation date
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg" />
          </label>
          <label className="text-xs font-semibold text-muted">
            Confirmation channel
            <select value={channel} onChange={(event) => setChannel(event.target.value as CustomerDecisionEvidenceType)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg">
              {channels.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Supporting evidence reference (optional)
            <input maxLength={300} value={evidenceReference} onChange={(event) => setEvidenceReference(event.target.value)} placeholder="Email thread, WhatsApp reference, PO number…" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg" />
          </label>
          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Notes (optional)
            <textarea rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg" />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <button type="button" disabled={working} onClick={onClose} className="rounded-control border border-border px-4 py-2 text-xs font-bold text-fg">Cancel</button>
          <button type="submit" disabled={working} className={`inline-flex items-center gap-2 rounded-control px-4 py-2 text-xs font-bold text-accent-fg disabled:opacity-60 ${decision === "ACCEPTED" ? "bg-success" : "bg-danger"}`}>
            {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {decision === "ACCEPTED" && audience === "employee" ? "Confirm & Notify Admin" : decision === "ACCEPTED" ? "Confirm Customer Acceptance" : "Record Customer Rejection"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
