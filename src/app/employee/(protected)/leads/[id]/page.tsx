"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  Loader2,
  Pencil,
  Phone,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { EmployeeLeadFollowUpPanel, type EmployeeFollowUpSummaryState } from "@/components/employee/EmployeeLeadFollowUpPanel";
import { EmployeeLeadEditModal } from "@/components/leads/EmployeeLeadEditModal";
import { LinkedWorkOrdersPanel } from "@/components/leads/LinkedWorkOrdersPanel";
import { Card } from "@/components/master-admin/ui/Card";
import { PriorityBadge } from "@/components/master-admin/ui/PriorityBadge";
import { LEAD_QUALITIES, QualityBadge } from "@/components/master-admin/ui/QualityBadge";
import { StatusBadge } from "@/components/master-admin/ui/StatusBadge";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { LeadQuotationPanel } from "@/components/quotations/LeadQuotationPanel";
import { LeadVisitsPanel } from "@/components/visits/LeadVisitsPanel";
import type { Quotation } from "@/lib/api/quotations";
import { getLead, updateLeadQuality, updateLeadStatus } from "@/lib/api/leads";
import { useAuth } from "@/lib/auth-context";
import { useLiveRefreshKey } from "@/lib/live-sync";
import { formatDate, formatDateTime } from "@/lib/format";
import { ApiError } from "@/lib/http";
import type { Lead, LeadQuality, LeadStatus, LeadVisit } from "@/lib/types";

function LeadField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-control border border-border bg-surface-2/60 p-3.5">
      <p className="label-caps text-[10px]">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-fg">{value || "—"}</p>
    </div>
  );
}

interface NextBestAction {
  title: string;
  description: string;
  ctaLabel?: string;
  href?: string;
}

function deriveNextBestAction({
  lead,
  followUpState,
  visits,
  quotations,
  nowMs,
}: {
  lead: Lead;
  followUpState: EmployeeFollowUpSummaryState | null;
  visits: LeadVisit[];
  quotations: Quotation[];
  nowMs: number | null;
}): NextBestAction {
  if (lead.dealStatus === "CLOSED_LOST") {
    return {
      title: "Deal Closed Lost",
      description: "Master Admin approved deal closure. Historical records remain intact; follow-ups and new quotations are paused.",
      href: "#quotations",
      ctaLabel: "View Closure Summary",
    };
  }
  if (lead.dealStatus === "CLOSURE_REQUESTED") {
    return {
      title: "Deal Closure Under Admin Review",
      description: "Your closure request is pending Master Admin review. Await approval or follow-up instructions.",
      href: "#quotations",
      ctaLabel: "View Request",
    };
  }
  if (lead.status === "Completed" || lead.status === "Approved") {
    return {
      title: `Lead ${lead.status}`,
      description: "This lead has been finalized by Master Admin. Linked quotations and work orders remain visible below for reference.",
    };
  }
  if (followUpState?.reviewRequired && !followUpState.closed) {
    return {
      title: "Await Admin Follow-up Authorization",
      description: `Follow-up limit (${followUpState.attempts}/${followUpState.maxAttempts}) reached. Master Admin must authorize additional attempts or close follow-ups.`,
    };
  }
  if (followUpState?.nextFollowUpAt && !followUpState.closed && nowMs !== null && new Date(followUpState.nextFollowUpAt).getTime() <= nowMs) {
    return {
      title: "Follow-up Due / Overdue",
      description: `Scheduled call back (${formatDateTime(followUpState.nextFollowUpAt)}) is due. Contact the customer and record your call response.`,
      ctaLabel: "Record Follow-up",
      href: "#follow-ups",
    };
  }

  const activeVisit = visits.find((v) => v.status === "SCHEDULED" || v.status === "RESCHEDULED");
  if (activeVisit) {
    return {
      title: "Upcoming Customer Visit",
      description: `${activeVisit.title} is scheduled for ${formatDateTime(activeVisit.scheduledStart)}. Review details or mark complete once done.`,
      ctaLabel: "View Visit",
      href: "#visits",
    };
  }

  if (followUpState && followUpState.attempts === 0 && !followUpState.closed) {
    return {
      title: "Contact Newly Assigned Lead",
      description: "No live follow-ups have been logged yet. Call the customer and record the initial response.",
      ctaLabel: "Record First Call",
      href: "#follow-ups",
    };
  }

  const approvedToSend = quotations.find((q) => q.status === "APPROVED");
  if (approvedToSend) {
    return {
      title: "Approved Quotation Ready to Send",
      description: `${approvedToSend.quotationNumber} v${approvedToSend.version} is approved by Master Admin. Download the PDF and send it to the customer below.`,
      ctaLabel: "Send Quotation Below",
      href: "#quotations",
    };
  }

  const sentQuote = quotations.find((q) => q.status === "SENT");
  if (sentQuote) {
    return {
      title: "Awaiting Customer Decision",
      description: `${sentQuote.quotationNumber} v${sentQuote.version} was sent to the customer. Record acceptance, rejection, or schedule follow-up below.`,
      ctaLabel: "Record Response Below",
      href: "#quotations",
    };
  }

  if (quotations.some((q) => q.status === "PENDING_APPROVAL")) {
    return {
      title: "Quotation Awaiting Master Admin Approval",
      description: "Your submitted quotation is pending internal approval from Master Admin before it can be sent to the customer.",
      ctaLabel: "View Quotations",
      href: "#quotations",
    };
  }

  if (quotations.some((q) => q.status === "REVISION_REQUESTED")) {
    return {
      title: "Quotation Revision Requested",
      description: "Master Admin or the customer requested changes on your quotation. Review the feedback and start a new revision.",
      ctaLabel: "Open Quotation",
      href: `#quotations`,
    };
  }

  const pendingVerify = quotations.find(
    (q) => q.customerDecisionStatus === "ACCEPTED" && q.customerDecisionVerificationStatus === "PENDING_VERIFICATION"
  );
  if (pendingVerify) {
    return {
      title: "Acceptance Reported — Awaiting Verification",
      description: `${pendingVerify.quotationNumber} acceptance is reported. Master Admin will verify and convert it into a Work Order.`,
      ctaLabel: "View Status Below",
      href: "#quotations",
    };
  }

  if (quotations.some((q) => q.customerDecisionStatus === "ACCEPTED")) {
    return {
      title: "Customer Accepted Quotation",
      description: "Customer acceptance is confirmed. Master Admin can convert the accepted quotation into an execution Work Order.",
    };
  }

  const rejectedQuote = quotations.find((q) => q.status === "REJECTED");
  if (rejectedQuote) {
    return {
      title: "Quotation Rejected — Revise or Request Closure",
      description: "Create a revised quotation with updated pricing/scope or submit a Deal Closure Request for Master Admin review.",
      ctaLabel: "Open Quotation Actions",
      href: `#quotations`,
    };
  }

  const showsInterest =
    lead.quality === "HOT" ||
    lead.quality === "WARM" ||
    followUpState?.lastInterestLevel === "Interested" ||
    followUpState?.quotationRequired;

  if (showsInterest && quotations.length === 0) {
    return {
      title: "Prepare Inline Quotation",
      description: "Customer interest is positive and no quotation is linked yet. Check 'Customer requested a quotation' in Follow-ups or create one below.",
      ctaLabel: "Prepare Quotation",
      href: "#follow-ups",
    };
  }

  return {
    title: "Continue Lead Follow-up",
    description: "Keep lead quality updated, schedule your next call or customer visit, and prepare a quotation when requirements are confirmed.",
    ctaLabel: "Log Follow-up",
    href: "#follow-ups",
  };
}

export default function EmployeeLeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const { push } = useToast();

  const [result, setResult] = useState<{ id: string; lead: Lead | null } | null>(null);
  const [requestError, setRequestError] = useState<{ id: string; message: string; revoked?: boolean } | null>(null);

  const [editOpen, setEditOpen] = useState(false);

  const [savingStatus, setSavingStatus] = useState<LeadStatus | null>(null);
  const [statusError, setStatusError] = useState("");

  const [selectedQuality, setSelectedQuality] = useState<LeadQuality | "">("");
  const [qualityReason, setQualityReason] = useState("");
  const [savingQuality, setSavingQuality] = useState(false);
  const [qualityError, setQualityError] = useState("");
  const [qualityNotice, setQualityNotice] = useState("");

  const [followUpState, setFollowUpState] = useState<EmployeeFollowUpSummaryState | null>(null);
  const [visits, setVisits] = useState<LeadVisit[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [quotationRefreshKey, setQuotationRefreshKey] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const reloadLead = useCallback(() => {
    getLead(id)
      .then((fresh) => {
        if (fresh) {
          setResult({ id, lead: fresh });
          setSelectedQuality(fresh.quality ?? "");
        }
      })
      .catch(() => null);
  }, [id]);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleFollowUpChange = useCallback((state: EmployeeFollowUpSummaryState) => {
    setFollowUpState(state);
  }, []);

  const handleVisitsChange = useCallback((rows: LeadVisit[]) => {
    setVisits(rows);
  }, []);

  const handleQuotationsChange = useCallback((rows: Quotation[]) => {
    setQuotations(rows);
  }, []);

  const liveKey = useLiveRefreshKey(["leads", "follow-ups", "visits", "quotations", "purchase-orders", "works"]);

  useEffect(() => {
    let active = true;
    getLead(id)
      .then((lead) => {
        if (!active) return;
        setResult({ id, lead: lead ?? null });
        setSelectedQuality(lead?.quality ?? "");
        setRequestError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const message = reason instanceof Error ? reason.message : "Could not load this lead.";
        const revoked = reason instanceof ApiError && (reason.status === 403 || reason.status === 404);
        setRequestError({ id, message, revoked });
      });
    return () => {
      active = false;
    };
  }, [id, liveKey]);

  const lead = result?.id === id ? result.lead : undefined;
  const loadError = requestError?.id === id ? requestError : null;

  const nextAction = useMemo(() => {
    if (!lead) return null;
    return deriveNextBestAction({ lead, followUpState, visits, quotations, nowMs });
  }, [lead, followUpState, visits, quotations, nowMs]);

  if (lead === null) notFound();
  if (lead === undefined) {
    if (loadError) {
      return (
        <div className="space-y-4">
          <Link href="/employee/leads" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to My Leads
          </Link>
          <Card className="border-danger/30 bg-danger-soft/50">
            <p role="alert" className="text-sm font-semibold text-danger">
              {loadError.message}
            </p>
          </Card>
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading lead details…
      </div>
    );
  }

  const finalizedByAdmin = lead.status === "Approved" || lead.status === "Completed";
  const salesOwnerLabel = !lead.assignedEmployeeId
    ? "Unassigned"
    : user?.employeeId && String(lead.assignedEmployeeId) === String(user.employeeId)
      ? user.name
      : "Assigned Sales Owner";

  async function handleStatusTransition(nextStatus: "In Progress" | "Submitted") {
    if (!lead || savingStatus || finalizedByAdmin || lead.status === nextStatus) return;
    setSavingStatus(nextStatus);
    setStatusError("");
    try {
      const updated = await updateLeadStatus(lead.id, nextStatus);
      setResult({ id, lead: updated });
      push({
        kind: "success",
        title: "Lead status updated",
        description: `${updated.code ?? "Lead"} moved to ${updated.status}.`,
      });
    } catch (reason: unknown) {
      if (reason instanceof ApiError && reason.status === 404) {
        const msg = "This lead is no longer assigned to you or was not found.";
        setStatusError(msg);
        setRequestError({ id, message: msg, revoked: true });
      } else {
        const msg = reason instanceof Error ? reason.message : "Could not update lead status.";
        setStatusError(msg);
        push({ kind: "error", title: "Status update failed", description: msg });
      }
    } finally {
      setSavingStatus(null);
    }
  }

  async function handleQualitySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lead || !selectedQuality || savingQuality) return;
    setSavingQuality(true);
    setQualityError("");
    setQualityNotice("");
    try {
      const updated = await updateLeadQuality(lead.id, selectedQuality, qualityReason);
      setResult({ id, lead: updated });
      setSelectedQuality(updated.quality ?? "");
      setQualityReason("");
      setQualityNotice(`Lead quality updated to ${updated.quality}.`);
      push({ kind: "success", title: "Lead quality updated", description: `Quality set to ${updated.quality}.` });
    } catch (reason: unknown) {
      const msg = reason instanceof Error ? reason.message : "Could not update lead quality.";
      setQualityError(msg);
    } finally {
      setSavingQuality(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/employee/leads" className="inline-flex items-center gap-2 text-sm font-semibold text-muted transition-colors hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to My Leads
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${lead.phone}`}
            className="inline-flex items-center gap-2 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden /> Call Customer
          </a>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-3.5 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit Details
          </button>
        </div>
      </div>

      {/* Header Card */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-num text-xs font-bold uppercase tracking-wider text-accent">
                {lead.code || "Assigned Lead"}
              </span>
              <span className="text-xs text-muted">· {lead.service}</span>
            </div>
            <h2 className="mt-1 break-words text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
              {lead.company || lead.clientName}
            </h2>
            {lead.contactPersonName && (
              <p className="mt-1 text-sm text-muted">Contact: {lead.contactPersonName}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <StatusBadge status={lead.status} />
            <QualityBadge quality={lead.quality} />
            <PriorityBadge priority={lead.priority} />
          </div>
        </div>
      </Card>

      {/* Next Best Action Hint */}
      {nextAction && (
        <Card className="border-accent/30 bg-accent-soft/25">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-accent text-accent-fg">
                <Compass className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="label-caps text-[10px] text-accent">Next Best Action</p>
                <p className="mt-0.5 text-sm font-bold text-fg">{nextAction.title}</p>
                <p className="mt-0.5 text-xs text-muted">{nextAction.description}</p>
              </div>
            </div>
            {nextAction.ctaLabel && nextAction.href && (
              nextAction.href.startsWith("#") ? (
                <a
                  href={nextAction.href}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
                >
                  {nextAction.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : (
                <Link
                  href={nextAction.href}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-control bg-accent px-3.5 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover"
                >
                  {nextAction.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              )
            )}
          </div>
        </Card>
      )}

      {/* 1. Customer Overview */}
      <Card className="space-y-5">
        <div>
          <h3 className="text-base font-bold text-fg">1. Customer Overview</h3>
          <p className="mt-0.5 text-xs text-muted">Customer profile, lead origin, and service requirement details.</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <LeadField label="Customer Name" value={lead.clientName} />
          <LeadField label="Company / Business" value={lead.company} />
          <LeadField label="Contact Person" value={lead.contactPersonName} />
          <LeadField label="Primary Mobile" value={lead.phone} />
          <LeadField label="Alternate Mobile" value={lead.alternatePhone} />
          <LeadField label="Email" value={lead.email} />
          <LeadField label="Service Required" value={lead.service} />
          <LeadField label="Quantity / Size / Dimensions" value={lead.quantitySizeDimensions} />
          <LeadField
            label="Lead Source & Origin"
            value={lead.creationSource ? `${lead.source} (${lead.creationSource.replaceAll("_", " ")})` : lead.source}
          />
          <LeadField label="Location / Address" value={lead.locationAddress} />
          <LeadField label="Preferred Contact Time" value={lead.preferredContactTime} />
          <LeadField label="Expected Completion" value={formatDate(lead.deadline)} />
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div>
            <p className="label-caps text-[10px]">Requirement Summary</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-fg">
              {lead.requirement || "No requirement summary provided."}
            </p>
          </div>
          {lead.description && lead.description !== lead.requirement && (
            <div>
              <p className="label-caps text-[10px]">Detailed Description</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted">{lead.description}</p>
            </div>
          )}
          {lead.notes && (
            <div className="rounded-control border border-border bg-surface-2/60 p-3">
              <p className="label-caps text-[10px]">Additional Notes</p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-fg">{lead.notes}</p>
            </div>
          )}
        </div>
      </Card>

      {/* 2. Lead Status, Quality & Assignment */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Status Management */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-fg">Lead Workflow Status</h3>
              <p className="mt-0.5 text-xs text-muted">
                Independent of Lead Quality and Work Order completion.
              </p>
            </div>
            <StatusBadge status={lead.status} />
          </div>

          {finalizedByAdmin ? (
            <p className="flex items-start gap-2 rounded-control border border-border bg-surface-2/60 p-3 text-xs text-muted">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              Finalized by Master Admin ({lead.status}). Status cannot be modified by Employee.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted">Available employee status transitions:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingStatus !== null || lead.status === "In Progress"}
                  onClick={() => void handleStatusTransition("In Progress")}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
                >
                  {savingStatus === "In Progress" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                  Mark In Progress
                </button>
                <button
                  type="button"
                  disabled={savingStatus !== null || lead.status === "Submitted"}
                  onClick={() => void handleStatusTransition("Submitted")}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-2 text-xs font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  {savingStatus === "Submitted" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                  Submit Lead
                </button>
              </div>
              {lead.status === "Changes Requested" && (
                <p className="flex items-center gap-1.5 text-xs text-warning">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  Admin requested changes — update details and resubmit.
                </p>
              )}
            </div>
          )}

          {statusError && (
            <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-2.5 text-xs text-danger">
              {statusError}
            </p>
          )}
        </Card>

        {/* Assignment Details */}
        <Card className="space-y-3 lg:col-span-2">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-muted" aria-hidden />
            <h3 className="text-sm font-bold text-fg">Assignment &amp; Record Details</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <LeadField label="Current Sales Owner" value={salesOwnerLabel} />
            <LeadField label="Assigned Date" value={formatDateTime(lead.assignedDate || lead.createdAt)} />
            <LeadField
              label="Created By"
              value={lead.createdByName || (lead.createdByRole === "EMPLOYEE" ? "Employee" : "Master Admin")}
            />
            <LeadField label="Enquiry Date" value={formatDate(lead.enquiryDate)} />
            <LeadField label="Created At" value={formatDateTime(lead.createdAt)} />
            <LeadField label="Updated At" value={formatDateTime(lead.updatedAt)} />
          </div>
        </Card>
      </div>

      {/* Lead Quality */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-fg">Lead Quality</h3>
            <p className="mt-0.5 text-xs text-muted">
              Quality is tracked independently of workflow status, follow-ups, and visits.
            </p>
          </div>
          <QualityBadge quality={lead.quality} />
        </div>

        <form onSubmit={handleQualitySubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            value={selectedQuality}
            onChange={(event) => setSelectedQuality(event.target.value as LeadQuality | "")}
            aria-label="Update lead quality"
            className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 sm:w-48"
          >
            <option value="" disabled>Select quality…</option>
            {LEAD_QUALITIES.map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
          <input
            value={qualityReason}
            onChange={(event) => setQualityReason(event.target.value)}
            maxLength={500}
            placeholder="Reason for quality change (optional)"
            className="min-w-0 flex-1 rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <button
            type="submit"
            disabled={savingQuality || !selectedQuality || selectedQuality === (lead.quality ?? "")}
            className="inline-flex items-center justify-center gap-2 rounded-control bg-accent px-4 py-2 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {savingQuality && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Save quality
          </button>
        </form>

        {qualityError && (
          <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            {qualityError}
          </p>
        )}
        {qualityNotice && (
          <p role="status" className="rounded-control border border-success/30 bg-success-soft p-3 text-sm text-success">
            {qualityNotice}
          </p>
        )}

        {Boolean(lead.qualityHistory?.length) && (
          <ol className="space-y-2 border-t border-border pt-4 text-xs">
            {[...(lead.qualityHistory ?? [])].reverse().map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-2/60 px-3 py-2"
              >
                <span className="font-semibold text-fg">
                  {item.fromQuality ?? "Unclassified"} → {item.toQuality ?? "Unclassified"}
                  {item.reason ? ` · ${item.reason}` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <CalendarDays className="h-3 w-3" aria-hidden />
                  {formatDateTime(item.timestamp)} · {item.actor}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {/* 3. Call Follow-ups */}
      <div id="follow-ups">
        <EmployeeLeadFollowUpPanel
          leadId={lead.id}
          lead={lead}
          quotations={quotations}
          onStateChange={handleFollowUpChange}
          onQuotationSaved={() => setQuotationRefreshKey((n) => n + 1)}
          onLeadUpdated={reloadLead}
        />
      </div>

      {/* 4. Customer Visits */}
      <LeadVisitsPanel
        leadId={lead.id}
        defaultContactPerson={lead.contactPersonName}
        audience="employee"
        onVisitsChange={handleVisitsChange}
      />

      {/* 5. Quotations */}
      <div id="quotations">
        <LeadQuotationPanel
          leadId={lead.id}
          lead={lead}
          audience="employee"
          refreshSignal={quotationRefreshKey}
          onQuotationsChange={handleQuotationsChange}
          onLeadUpdated={(updated) => {
            if (updated) setResult({ id, lead: updated });
            else reloadLead();
          }}
        />
      </div>

      {/* 6. Linked Work Orders */}
      <LinkedWorkOrdersPanel leadId={lead.id} audience="employee" />

      {/* Edit Details Modal */}
      {editOpen && (
        <EmployeeLeadEditModal
          open
          lead={lead}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setResult({ id, lead: updated });
          }}
        />
      )}
    </div>
  );
}
