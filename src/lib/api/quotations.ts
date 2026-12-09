import { ApiError, http, toQueryString } from "../http";
import type { Priority, Work } from "../types";
import type {
  PurchaseOrderStatus,
  QuotationCommercialContext,
  QuotationCommercialSummary,
} from "./purchaseOrders";

export type QuotationStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED"
  | "REVISION_REQUESTED";

export type QuotationApprovalStatus =
  | "NOT_SUBMITTED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "REVISION_REQUESTED";

export type CustomerDecisionStatus =
  | "NOT_SENT"
  | "SENT"
  | "ACCEPTED"
  | "REJECTED"
  | "CHANGES_REQUESTED";

export type CustomerDecisionEvidenceType =
  | "EMAIL"
  | "WHATSAPP"
  | "SIGNED_DOCUMENT"
  | "IN_PERSON"
  | "PHONE_CALL"
  | "OTHER";

export type AdvancePaymentType = "NONE" | "PERCENTAGE" | "FIXED_INR";
export type CustomerDecisionVerificationStatus = "NONE" | "PENDING_VERIFICATION" | "VERIFIED";

export const CUSTOMER_REJECTION_CATEGORIES: Array<{ code: string; label: string }> = [
  { code: "BUDGET_ISSUE", label: "Budget Issue" },
  { code: "HIGH_PRICING", label: "High Pricing" },
  { code: "SELECTED_ANOTHER_AGENCY", label: "Selected Another Agency" },
  { code: "PROJECT_CANCELLED", label: "Project Cancelled" },
  { code: "SERVICE_NOT_REQUIRED", label: "Service Not Required" },
  { code: "TIMELINE_ISSUE", label: "Timeline Issue" },
  { code: "OTHER", label: "Other" },
];

const REJECTION_LABEL_MAP: Record<string, string> = {
  BUDGET_ISSUE: "Budget Issue",
  "budget unavailable": "Budget Issue",
  HIGH_PRICING: "High Pricing",
  "price too high": "High Pricing",
  SELECTED_ANOTHER_AGENCY: "Selected Another Agency",
  "competitor selected": "Selected Another Agency",
  PROJECT_CANCELLED: "Project Cancelled",
  "requirement cancelled": "Project Cancelled",
  SERVICE_NOT_REQUIRED: "Service Not Required",
  "not interested": "Service Not Required",
  TIMELINE_ISSUE: "Timeline Issue",
  OTHER: "Other",
  other: "Other",
};

export function customerRejectionLabel(value?: string | null): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "Not Recorded";
  return REJECTION_LABEL_MAP[raw] || REJECTION_LABEL_MAP[raw.toLowerCase()] || raw;
}

export const QUOTATION_REJECTION_CATEGORIES = [
  "Price too high",
  "Competitor selected",
  "Budget unavailable",
  "Requirement cancelled",
  "Not interested",
  "Other",
] as const;

export const QUOTATION_SERVICE_GROUPS: Array<{ group: string; items: string[] }> = [
  {
    group: "Media & Offline Advertising",
    items: [
      "Print Media",
      "Electronic Media",
      "Radio Ads",
      "Outdoor Advertising",
      "Promotional Vans",
      "Digital Wall Painting",
      "LED Screens",
    ],
  },
  {
    group: "Print, Events & Gifting",
    items: ["Flex & Offset Printing", "Event Management", "Corporate Gifting"],
  },
  {
    group: "Digital Marketing",
    items: ["Digital Marketing"],
  },
  {
    group: "Web, Mobile & Custom Software",
    items: ["Website", "Web Application", "Mobile Application", "UI/UX Design", "Custom Software"],
  },
];

export interface QuotationChangeRequestDetails {
  requestedAmountPaise?: number;
  requestedChanges?: string;
  followUpDate?: string;
}

export interface CustomerDecisionRecord {
  outcome: "ACCEPTED" | "REJECTED" | "CHANGES_REQUESTED";
  evidenceType?: CustomerDecisionEvidenceType;
  evidenceReference?: string;
  note: string;
  rejectionCategory?: string;
  rejectionReason?: string;
  decidedAt: string;
  recordedByName?: string;
  quotationVersion?: number;
  negotiationRequired?: boolean;
  followUpDate?: string;
}

export interface QuotationLineItemInput {
  serviceId?: string;
  serviceName: string;
  description: string;
  quantityMilli: number;
  unit: string;
  unitRatePaise: number;
  discountBps: number;
  taxRateBps: number;
}

export interface QuotationLineItem extends QuotationLineItemInput {
  id: string;
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export interface QuotationTotals {
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
}

export interface QuotationWorkSummary {
  id: string;
  code: string;
  title: string;
  service: string;
  status: string;
  deadline?: string;
  progress?: number;
  employeeId?: string;
  assignedEmployeeName?: string;
  assignedEmployeeRole?: string;
  teamDepartment?: string;
  canEmployeeOpen?: boolean;
}

export interface QuotationHistoryEntry {
  id: string;
  action: string;
  fromStatus?: QuotationStatus;
  toStatus?: QuotationStatus;
  version: number;
  actorId: string;
  actorName: string;
  note?: string;
  at: string;
}

export interface QuotationVersion {
  version: number;
  status: QuotationStatus;
  approvalStatus: QuotationApprovalStatus;
  title?: string;
  preparedByName?: string;
  scopeOfWork?: string;
  deliverables?: string;
  estimatedTimeline?: string;
  exclusions?: string;
  advancePaymentType?: AdvancePaymentType;
  advancePaymentValue?: number;
  advancePaymentValueUnit?: "BASIS_POINTS" | "PAISE";
  paymentMilestones?: string;
  lineItems: QuotationLineItem[];
  totals: QuotationTotals;
  clientDetails: { name: string; company?: string; phone?: string; email?: string };
  leadCode?: string;
  validFrom: string;
  validUntil: string;
  currency: "INR";
  paymentTerms: string;
  termsAndConditions: string;
  approvedAt?: string;
  approvedByName?: string;
  sentAt?: string;
  sentByName?: string;
  sentMethod?: "EMAIL" | "WHATSAPP" | "IN_PERSON" | "OTHER";
  sentVersion?: number;
  sentReference?: string;
  sentNote?: string;
  rejectionType?: "APPROVAL" | "CUSTOMER";
  rejectionCategory?: string;
  rejectionReason?: string;
  customerDecisionStatus?: CustomerDecisionStatus;
  customerDecisionVerificationStatus?: CustomerDecisionVerificationStatus;
  customerDecisionVerifiedAt?: string;
  customerDecisionVerifiedByName?: string;
  customerDecisionVerificationNote?: string;
  customerDecision?: CustomerDecisionRecord;
  convertedWorkId?: string;
  convertedWorkCode?: string;
  convertedAt?: string;
  convertedWorkSummary?: QuotationWorkSummary;
  capturedAt?: string;
}

export interface Quotation extends QuotationVersion {
  id: string;
  quotationNumber: string;
  leadId?: string;
  followUpId?: string;
  clientId: string;
  createdBy: string;
  createdByEmployeeId?: string;
  assignedSalesEmployeeId?: string;
  version: number;
  status: QuotationStatus;
  approvalStatus: QuotationApprovalStatus;
  internalNotes?: string;
  approvedAt?: string;
  approvedBy?: string;
  submittedAt?: string;
  sentAt?: string;
  sentBy?: string;
  revisionReason?: string;
  revisionRequestedAt?: string;
  rejectionReason?: string;
  rejectionType?: "APPROVAL" | "CUSTOMER";
  changeRequestDetails?: QuotationChangeRequestDetails;
  customerDecisionVerifiedAt?: string;
  customerDecisionVerifiedByName?: string;
  customerDecisionVerificationNote?: string;
  customerDecisionHistory?: CustomerDecisionRecord[];
  convertedByName?: string;
  versions: QuotationVersion[];
  history: QuotationHistoryEntry[];
  commercialSummary?: QuotationCommercialSummary;
  commercialContext?: QuotationCommercialContext;
  createdAt: string;
  updatedAt: string;
}

export function getActiveSentQuotationVersion(quotation: Quotation): QuotationVersion | null {
  const snapshots = [...(quotation.versions ?? []), quotation]
    .filter((version) =>
      version.approvalStatus === "APPROVED" &&
      Boolean(version.sentAt || version.sentVersion === version.version)
    )
    .sort((a, b) => b.version - a.version);
  const active = snapshots[0];
  if (!active || active.status !== "SENT" || new Date(active.validUntil).getTime() < Date.now()) return null;
  if ((quotation.customerDecisionHistory ?? []).some((decision) => decision.quotationVersion === active.version)) {
    return null;
  }
  return active;
}

export function getAcceptedQuotationVersion(quotation: Quotation): QuotationVersion | null {
  return [...(quotation.versions ?? []), quotation]
    .filter((version) =>
      version.approvalStatus === "APPROVED" &&
      version.status === "ACCEPTED" &&
      version.customerDecisionStatus === "ACCEPTED" &&
      version.customerDecision?.outcome === "ACCEPTED"
    )
    .sort((a, b) => b.version - a.version)[0] ?? null;
}

export interface QuotationDraftInput {
  title?: string;
  scopeOfWork?: string;
  deliverables?: string;
  estimatedTimeline?: string;
  exclusions?: string;
  advancePaymentType?: AdvancePaymentType;
  advancePaymentValue?: number;
  advancePaymentValueUnit?: "BASIS_POINTS" | "PAISE";
  paymentMilestones?: string;
  followUpId?: string;
  lineItems: QuotationLineItemInput[];
  validFrom: string;
  validUntil: string;
  currency: "INR";
  paymentTerms: string;
  termsAndConditions: string;
  internalNotes: string;
}

export interface CreateQuotationInput extends QuotationDraftInput {
  leadId?: string;
  clientId?: string;
  assignedSalesEmployeeId?: string;
}

export interface QuotationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface QuotationCatalogService {
  id: string;
  name: string;
}

function actionOptions(idempotencyKey: string) {
  return { headers: { "Idempotency-Key": idempotencyKey } };
}

export async function getQuotationsPage(filters: {
  page?: number;
  limit?: number;
  search?: string;
  status?: QuotationStatus | "All";
  poStatus?: PurchaseOrderStatus | "AWAITING_VERIFICATION" | "All";
  leadId?: string;
  expiringOnly?: "true" | "false";
  awaitingWorkAssignment?: "true" | "false";
} = {}): Promise<{ quotations: Quotation[]; meta: QuotationMeta }> {
  const response = await http.get<{ data: Quotation[]; meta: QuotationMeta }>(
    `/quotations${toQueryString(filters)}`,
    { withMeta: true, cache: "no-store" }
  );
  return { quotations: response.data, meta: response.meta };
}

export async function getQuotation(id: string): Promise<Quotation | undefined> {
  try {
    return await http.get<Quotation>(`/quotations/${encodeURIComponent(id)}`, { cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return undefined;
    throw error;
  }
}

export async function getQuotationSummary(): Promise<{ expiringSoon: number; expired: number }> {
  return http.get("/quotations/summary", { cache: "no-store" });
}

export async function getQuotationCatalog(): Promise<QuotationCatalogService[]> {
  return http.get("/quotations/catalog", { cache: "no-store" });
}

export async function createQuotation(input: CreateQuotationInput, idempotencyKey: string): Promise<Quotation> {
  return http.post("/quotations", input, actionOptions(idempotencyKey));
}

export async function updateQuotationDraft(id: string, input: QuotationDraftInput): Promise<Quotation> {
  return http.patch(`/quotations/${encodeURIComponent(id)}`, input);
}

export async function submitQuotation(id: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/submit`, {}, actionOptions(key));
}

export async function approveQuotation(id: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/approve`, {}, actionOptions(key));
}

export async function rejectQuotation(id: string, reason: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/reject`, { reason }, actionOptions(key));
}

export async function requestQuotationRevision(id: string, reason: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/request-revision`, { reason }, actionOptions(key));
}

export interface RecordSentInput {
  sentMethod: NonNullable<Quotation["sentMethod"]>;
  sentReference?: string;
  sentNote?: string;
}

export async function recordQuotationSent(
  id: string,
  input: NonNullable<Quotation["sentMethod"]> | RecordSentInput,
  key: string
): Promise<Quotation> {
  const payload = typeof input === "string" ? { sentMethod: input } : input;
  return http.post(`/quotations/${encodeURIComponent(id)}/sent`, payload, actionOptions(key));
}

export interface CustomerDecisionInput {
  decision: "ACCEPTED" | "REJECTED" | "CHANGES_REQUESTED";
  version?: number;
  evidenceType?: CustomerDecisionEvidenceType;
  evidenceReference?: string;
  note?: string;
  decidedAt?: string;
  negotiationRequired?: boolean;
  requestedAmountPaise?: number;
  requestedChanges?: string;
  followUpDate?: string;
  rejectionCategory?: string;
  rejectionRemarks?: string;
}

export async function verifyCustomerDecision(
  id: string,
  input: { version?: number; note?: string; evidenceReference?: string },
  key: string
): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/verify-customer-decision`, input, actionOptions(key));
}

export interface GroupedCatalogService {
  group: string;
  items: QuotationCatalogService[];
}

export function groupQuotationCatalog(dbServices: QuotationCatalogService[]): {
  grouped: GroupedCatalogService[];
  flat: QuotationCatalogService[];
} {
  const byLowerName = new Map<string, QuotationCatalogService>();
  for (const svc of dbServices) {
    byLowerName.set(svc.name.trim().toLowerCase(), svc);
  }
  const seen = new Set<string>();
  const grouped: GroupedCatalogService[] = QUOTATION_SERVICE_GROUPS.map((grp) => ({
    group: grp.group,
    items: grp.items.map((name) => {
      const existing = byLowerName.get(name.toLowerCase());
      seen.add(name.toLowerCase());
      return existing ?? { id: "", name };
    }),
  }));
  const extra = dbServices.filter((svc) => !seen.has(svc.name.trim().toLowerCase()));
  if (extra.length > 0) {
    grouped.push({ group: "Other Agency Services", items: extra });
  }
  const flat = grouped.flatMap((g) => g.items);
  return { grouped, flat };
}

export interface ConvertToWorkInput {
  version?: number;
  title: string;
  description?: string;
  scope?: string;
  deliverables?: string;
  estimatedTimeline?: string;
  service?: string;
  priority: Priority;
  startDate?: string;
  deadline: string;
  employeeId: string;
  projectId?: string;
  executionWorkflowTemplateId?: string;
  printingItems?: Work["printingItems"];
  displayLocations?: Work["displayLocations"];
  teamDepartment?: string;
  notes?: string;
  legacyAdvanceDuePaise?: number;
  legacyAdvanceReviewNote?: string;
  commercialOverride?: boolean;
  commercialOverrideReason?: string;
}

export async function recordCustomerDecision(
  id: string,
  input: CustomerDecisionInput | ("ACCEPTED" | "REJECTED" | "CHANGES_REQUESTED"),
  noteOrKey: string,
  maybeKey?: string
): Promise<Quotation> {
  const payload =
    typeof input === "string"
      ? { decision: input, note: noteOrKey }
      : input;
  const key = typeof input === "string" ? (maybeKey ?? "") : noteOrKey;
  return http.post(`/quotations/${encodeURIComponent(id)}/customer-decision`, payload, actionOptions(key));
}

export async function convertQuotationToWork(
  id: string,
  input: ConvertToWorkInput,
  key: string
): Promise<{ work: Work; quotation: Quotation; workRoute: string }> {
  return http.post(`/quotations/${encodeURIComponent(id)}/convert-to-work`, input, actionOptions(key));
}

export async function expireQuotation(id: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/expire`, {}, actionOptions(key));
}

export async function startQuotationRevision(id: string, key: string): Promise<Quotation> {
  return http.post(`/quotations/${encodeURIComponent(id)}/revise`, {}, actionOptions(key));
}

export async function getQuotationPdf(id: string, version?: number): Promise<Blob> {
  return http.getBlob(
    `/quotations/${encodeURIComponent(id)}/pdf${toQueryString({ version })}`,
    { cache: "no-store" }
  );
}

export function formatPaise(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const cents = String(paise % 100).padStart(2, "0");
  return `INR ${new Intl.NumberFormat("en-IN").format(rupees)}.${cents}`;
}

export function formatQuotationDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function parseRupeesToPaise(value: string): number | null {
  const normalized = value.trim().replace(/,/g, "");
  const match = normalized.match(/^(\d{1,12})(?:\.(\d{0,2}))?$/);
  if (!match) return null;
  const paise = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  return paise <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(paise) : null;
}

export function parseRateToBps(value: string): number | null {
  const normalized = value.trim();
  const match = normalized.match(/^(\d{1,3})(?:\.(\d{0,2}))?$/);
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || "0");
  return bps <= 10_000 ? bps : null;
}

export function parseQuantityToMilli(value: string): number | null {
  const normalized = value.trim();
  const match = normalized.match(/^(\d{1,7})(?:\.(\d{0,3}))?$/);
  if (!match) return null;
  const milli = Number(match[1]) * 1000 + Number((match[2] ?? "").padEnd(3, "0") || "0");
  return milli > 0 && milli <= 1_000_000_000 ? milli : null;
}

export function calculatePreviewLine(item: Pick<QuotationLineItemInput, "quantityMilli" | "unitRatePaise" | "discountBps" | "taxRateBps">) {
  const roundHalfUp = (numerator: bigint, denominator: bigint) =>
    (numerator + denominator / BigInt(2)) / denominator;
  const subtotal = roundHalfUp(BigInt(item.quantityMilli) * BigInt(item.unitRatePaise), BigInt(1000));
  const discount = roundHalfUp(subtotal * BigInt(item.discountBps), BigInt(10_000));
  const tax = roundHalfUp((subtotal - discount) * BigInt(item.taxRateBps), BigInt(10_000));
  const total = subtotal - discount + tax;
  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
  if ([subtotal, discount, tax, total].some((amount) => amount > maxSafe)) {
    throw new RangeError("The line amount exceeds the supported quotation total");
  }
  return { subtotalPaise: Number(subtotal), discountPaise: Number(discount), taxPaise: Number(tax), totalPaise: Number(total) };
}
