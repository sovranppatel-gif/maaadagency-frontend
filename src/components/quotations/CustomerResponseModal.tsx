"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/master-admin/ui/Modal";
import {
  CUSTOMER_REJECTION_CATEGORIES,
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
  const isRejection = decision === "REJECTED";
  const [date, setDate] = useState(todayDateInput);
  const [channel, setChannel] = useState<CustomerDecisionEvidenceType>("PHONE_CALL");
  const [rejectionCategory, setRejectionCategory] = useState("");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [notes, setNotes] = useState("");
  const [negotiationRequired, setNegotiationRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const keyRef = useRef<string | null>(null);

  const trimmedNotes = notes.trim();
  const rejectionValid =
    !isRejection || (Boolean(rejectionCategory) && trimmedNotes.length >= 5 && Boolean(date));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setError("");
    if (isRejection) {
      if (!rejectionCategory) {
        setError("Select a customer rejection category.");
        return;
      }
      if (trimmedNotes.length < 5) {
        setError("Enter meaningful customer rejection remarks (at least 5 non-space characters).");
        return;
      }
      if (!date) {
        setError("Select the customer decision date.");
        return;
      }
    }

    setWorking(true);
    keyRef.current ??= crypto.randomUUID();
    try {
      const updated = await recordCustomerDecision(
        quotation.id,
        {
          decision,
          version,
          evidenceType: channel,
          evidenceReference: evidenceReference.trim() || undefined,
          note: trimmedNotes || undefined,
          ...(isRejection
            ? {
                rejectionCategory,
                rejectionRemarks: trimmedNotes,
                negotiationRequired,
                followUpDate: followUpDate ? new Date(`${followUpDate}T11:00:00`).toISOString() : undefined,
              }
            : {}),
          decidedAt: date ? new Date(`${date}T12:00:00`).toISOString() : undefined,
        },
        keyRef.current
      );
      keyRef.current = null;
      onSaved(updated);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record the customer response.");
    } finally {
      setWorking(false);
    }
  }

  const customerName = quotation.clientDetails.company || quotation.clientDetails.name;
  const targetAmount =
    quotation.versions.find((item) => item.version === version)?.totals.grandTotalPaise ??
    quotation.totals.grandTotalPaise;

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
            <p className="label-caps text-[10px]">Exact Quotation Version</p>
            <p className="mt-1 font-num font-bold text-fg">{quotation.quotationNumber} v{version}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="label-caps text-[10px]">
              {decision === "ACCEPTED" ? "Accepted quotation amount" : "Quoted amount"}
            </p>
            <p className={`mt-1 font-num font-bold ${decision === "ACCEPTED" ? "text-success" : "text-fg"}`}>
              {formatPaise(targetAmount)}
            </p>
          </div>
        </div>

        {error && <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-xs text-danger">{error}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted">
            {isRejection ? "Customer decision date *" : "Confirmation date *"}
            <input
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            />
          </label>
          <label className="text-xs font-semibold text-muted">
            Communication channel
            <select
              value={channel}
              onChange={(event) => setChannel(event.target.value as CustomerDecisionEvidenceType)}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            >
              {channels.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          {isRejection && (
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Customer rejection category *
              <select
                required
                value={rejectionCategory}
                onChange={(event) => setRejectionCategory(event.target.value)}
                className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
              >
                <option value="">Select rejection category…</option>
                {CUSTOMER_REJECTION_CATEGORIES.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Supporting evidence reference (optional)
            <input
              maxLength={300}
              value={evidenceReference}
              onChange={(event) => setEvidenceReference(event.target.value)}
              placeholder="Email thread, WhatsApp reference, call log…"
              className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            />
          </label>

          <label className="text-xs font-semibold text-muted sm:col-span-2">
            {isRejection ? "Detailed rejection remarks * (min 5 non-space characters)" : "Notes (optional)"}
            <textarea
              rows={isRejection ? 3 : 2}
              required={isRejection}
              minLength={isRejection ? 5 : undefined}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={
                isRejection
                  ? "Explain the exact reason customer declined this version (pricing gap, competitor offer, delayed project…)"
                  : "Optional customer confirmation note..."
              }
              className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg"
            />
            {isRejection && trimmedNotes.length > 0 && trimmedNotes.length < 5 && (
              <span className="mt-1 block text-[11px] font-normal text-danger">
                Please enter at least 5 non-space characters ({trimmedNotes.length}/5).
              </span>
            )}
          </label>

          {isRejection && (
            <>
              <label className="flex items-center gap-2 text-xs font-semibold text-fg sm:col-span-2">
                <input
                  type="checkbox"
                  checked={negotiationRequired}
                  onChange={(e) => setNegotiationRequired(e.target.checked)}
                />
                Customer open to revised quotation / negotiation later
              </label>
              {negotiationRequired && (
                <label className="text-xs font-semibold text-muted sm:col-span-2">
                  Next follow-up date (optional)
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg sm:max-w-xs"
                  />
                </label>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <button
            type="button"
            disabled={working}
            onClick={onClose}
            className="rounded-control border border-border px-4 py-2 text-xs font-bold text-fg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={working || !rejectionValid}
            className={`inline-flex items-center gap-2 rounded-control px-4 py-2 text-xs font-bold text-accent-fg disabled:opacity-50 ${
              decision === "ACCEPTED" ? "bg-success" : "bg-danger"
            }`}
          >
            {working && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {decision === "ACCEPTED" && audience === "employee"
              ? "Confirm & Notify Admin"
              : decision === "ACCEPTED"
                ? "Confirm Customer Acceptance"
                : "Record Customer Rejection"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
