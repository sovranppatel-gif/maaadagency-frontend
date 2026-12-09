import { http, toQueryString } from "../http";

export type PurchaseOrderStatus =
  | "PENDING"
  | "RECEIVED"
  | "UNDER_VERIFICATION"
  | "VERIFIED"
  | "CHANGES_REQUIRED"
  | "NOT_REQUIRED";

export type CommercialPolicyMode =
  | "NEITHER_REQUIRED"
  | "REQUIRE_VERIFIED_PO"
  | "REQUIRE_VERIFIED_ADVANCE"
  | "REQUIRE_BOTH";

export type PoReadinessState =
  | "PO_PENDING"
  | "PO_AWAITING_VERIFICATION"
  | "PO_VERIFIED"
  | "PO_CHANGES_REQUIRED"
  | "PO_NOT_REQUIRED";

export type AdvanceReadinessState =
  | "NOT_REQUIRED"
  | "LEGACY_REVIEW_REQUIRED"
  | "ADVANCE_PENDING"
  | "ADVANCE_PARTIALLY_RECEIVED"
  | "ADVANCE_RECEIVED";

export interface PoAttachmentSnapshot {
  fileAssetId: string;
  name: string;
  mimeType?: string;
  size?: string;
  url: string;
  uploadedBy?: string;
  uploadedById?: string;
  uploadedAt?: string;
}

export interface PoRevisionSnapshot {
  id: string;
  revisionNumber: number;
  status: PurchaseOrderStatus;
  poNumber?: string;
  receivedDate?: string;
  expectedReceiptDate?: string;
  poAmountPaise?: number;
  customerReference?: string;
  customerContactPerson?: string;
  remarks?: string;
  attachments: string[];
  attachmentSnapshots: PoAttachmentSnapshot[];
  recordedByName?: string;
  recordedAt?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  verificationRemarks?: string;
  reason?: string;
  capturedAt?: string;
}

export interface PoHistoryEntry {
  id: string;
  action: string;
  fromStatus?: PurchaseOrderStatus;
  toStatus?: PurchaseOrderStatus;
  actorName?: string;
  note?: string;
  at: string;
}

export interface PurchaseOrderRecord {
  id: string;
  code: string;
  scopeKey: string;
  clientId: string;
  clientName: string;
  leadId?: string;
  leadCode?: string;
  quotationId: string;
  quotationNumber: string;
  quotationVersion: number;
  convertedWorkId?: string;
  convertedWorkCode?: string;
  salesEmployeeId?: string;
  status: PurchaseOrderStatus;
  poNumber: string;
  normalizedPoNumber?: string;
  receivedDate?: string;
  expectedReceiptDate?: string;
  poAmountPaise?: number | null;
  customerReference?: string;
  customerContactPerson?: string;
  remarks?: string;
  attachments: string[];
  attachmentSnapshots: PoAttachmentSnapshot[];
  recordedByName?: string;
  recordedAt?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
  notRequiredReason?: string;
  notRequiredByName?: string;
  notRequiredAt?: string;
  revisionHistory: PoRevisionSnapshot[];
  history: PoHistoryEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface QuotationAdvanceSummary {
  acceptedQuotationNumber: string;
  acceptedQuotationVersion: number;
  acceptedQuotationAmountPaise: number;
  requiredAdvancePaise: number | null;
  advanceLabel: string;
  legacyAdvanceNeedsReview: boolean;
  verifiedAdvanceReceivedPaise: number;
  verifiedReceivedPaise: number;
  pendingVerificationPaise: number;
  rejectedPaymentsPaise: number;
  scheduledMilestonesPaise: number;
  remainingRequiredAdvancePaise: number | null;
  outstandingBalancePaise: number;
  advanceState: AdvanceReadinessState;
  hasWorkOrder: boolean;
  workId?: string;
  workCode?: string;
}

export interface PoAmountDiscrepancy {
  hasDiscrepancy: boolean;
  poAmountPaise: number | null;
  acceptedQuotationAmountPaise: number;
  discrepancyPaise: number;
  message: string;
}

export interface CommercialReadiness {
  policyMode: CommercialPolicyMode;
  customerAcceptanceVerified: boolean;
  poStatus: PurchaseOrderStatus;
  poState: PoReadinessState;
  advanceState: AdvanceReadinessState;
  poSatisfied: boolean;
  advanceSatisfied: boolean;
  readyForAssignment: boolean;
  blockingReasons: string[];
  poAmountDiscrepancy: PoAmountDiscrepancy;
}

export interface QuotationCommercialContext {
  eligible?: boolean;
  purchaseOrder: PurchaseOrderRecord | null;
  advanceSummary: QuotationAdvanceSummary | null;
  readiness: CommercialReadiness | null;
  quotation?: unknown;
}

export interface QuotationCommercialSummary {
  poId?: string;
  poCode?: string;
  poNumber?: string;
  poStatus: PurchaseOrderStatus;
  poState: PoReadinessState;
  poAmountPaise: number | null;
  poAmountDiscrepancy: PoAmountDiscrepancy;
  advanceState: AdvanceReadinessState;
  requiredAdvancePaise: number | null;
  verifiedAdvanceReceivedPaise: number;
  remainingRequiredAdvancePaise: number | null;
  pendingVerificationPaise: number;
  outstandingBalancePaise: number;
  readyForAssignment: boolean;
  policyMode: CommercialPolicyMode;
  blockingReasons: string[];
  customerAcceptanceVerified: boolean;
}

export interface UploadedPoFile {
  id: string;
  name: string;
  mimeType?: string;
  size: string;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
}

function actionOptions(idempotencyKey: string) {
  return { headers: { "Idempotency-Key": idempotencyKey } };
}

export function poStatusLabel(status?: PurchaseOrderStatus | string): string {
  switch (status) {
    case "PENDING":
      return "PO Pending";
    case "RECEIVED":
      return "PO Received";
    case "UNDER_VERIFICATION":
      return "Under Verification";
    case "VERIFIED":
      return "PO Verified";
    case "CHANGES_REQUIRED":
      return "Changes Required";
    case "NOT_REQUIRED":
      return "PO Not Required";
    default:
      return "PO Pending";
  }
}

export function poStatusTone(status?: PurchaseOrderStatus | string): string {
  switch (status) {
    case "VERIFIED":
      return "bg-success-soft text-success";
    case "RECEIVED":
    case "UNDER_VERIFICATION":
      return "bg-info-soft text-info";
    case "CHANGES_REQUIRED":
      return "bg-danger-soft text-danger";
    case "NOT_REQUIRED":
      return "bg-surface-2 text-muted";
    default:
      return "bg-warning-soft text-warning";
  }
}

export function advanceStateLabel(state?: AdvanceReadinessState | string): string {
  switch (state) {
    case "ADVANCE_RECEIVED":
      return "Advance Received";
    case "ADVANCE_PARTIALLY_RECEIVED":
      return "Advance Partially Received";
    case "ADVANCE_PENDING":
      return "Advance Pending";
    case "LEGACY_REVIEW_REQUIRED":
      return "Advance Review Required";
    case "NOT_REQUIRED":
      return "No Advance Required";
    default:
      return "Advance Pending";
  }
}

export function advanceStateTone(state?: AdvanceReadinessState | string): string {
  switch (state) {
    case "ADVANCE_RECEIVED":
      return "bg-success-soft text-success";
    case "ADVANCE_PARTIALLY_RECEIVED":
      return "bg-info-soft text-info";
    case "LEGACY_REVIEW_REQUIRED":
      return "bg-danger-soft text-danger";
    case "NOT_REQUIRED":
      return "bg-surface-2 text-muted";
    default:
      return "bg-warning-soft text-warning";
  }
}

export function policyModeLabel(mode?: CommercialPolicyMode): string {
  switch (mode) {
    case "REQUIRE_VERIFIED_PO":
      return "Require Verified PO before Work Assignment";
    case "REQUIRE_VERIFIED_ADVANCE":
      return "Require Verified Advance before Work Assignment";
    case "REQUIRE_BOTH":
      return "Require Verified PO & Verified Advance";
    default:
      return "Advisory Only (Default — Legacy Compatible)";
  }
}

export async function getCommercialPolicy(): Promise<{ mode: CommercialPolicyMode }> {
  return http.get("/purchase-orders/policy", { cache: "no-store" });
}

export async function saveCommercialPolicy(mode: CommercialPolicyMode): Promise<{ mode: CommercialPolicyMode }> {
  return http.patch("/purchase-orders/policy", { mode });
}

export async function getQuotationCommercialContext(
  quotationId: string,
  version?: number
): Promise<QuotationCommercialContext> {
  return http.get(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}${toQueryString({ version })}`,
    { cache: "no-store" }
  );
}

export async function uploadPoAttachments(quotationId: string, files: File[]): Promise<UploadedPoFile[]> {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  return http.post(`/purchase-orders/quotation/${encodeURIComponent(quotationId)}/attachments`, form);
}

export async function downloadPrivatePoFile(fileAssetId: string): Promise<Blob> {
  return http.getBlob(`/files/${encodeURIComponent(fileAssetId)}/download`, { cache: "no-store" });
}

export interface SubmitPurchaseOrderInput {
  version?: number;
  status?: "RECEIVED" | "UNDER_VERIFICATION";
  poNumber: string;
  receivedDate: string;
  expectedReceiptDate?: string;
  poAmountPaise?: number;
  customerReference?: string;
  customerContactPerson?: string;
  remarks?: string;
  fileIds?: string[];
  idempotencyKey?: string;
}

export async function submitPurchaseOrder(
  quotationId: string,
  input: SubmitPurchaseOrderInput,
  key: string
): Promise<QuotationCommercialContext> {
  return http.post(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}/submit`,
    { ...input, idempotencyKey: input.idempotencyKey ?? key },
    actionOptions(key)
  );
}

export interface VerifyPurchaseOrderInput {
  version?: number;
  poNumber?: string;
  receivedDate?: string;
  expectedReceiptDate?: string;
  poAmountPaise?: number;
  customerReference?: string;
  customerContactPerson?: string;
  remarks?: string;
  fileIds?: string[];
  verificationRemarks?: string;
  idempotencyKey?: string;
}

export async function verifyPurchaseOrder(
  quotationId: string,
  input: VerifyPurchaseOrderInput,
  key: string
): Promise<QuotationCommercialContext> {
  return http.post(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}/verify`,
    { ...input, idempotencyKey: input.idempotencyKey ?? key },
    actionOptions(key)
  );
}

export async function requestPoChanges(
  quotationId: string,
  input: { version?: number; remarks: string; expectedReceiptDate?: string; idempotencyKey?: string },
  key: string
): Promise<QuotationCommercialContext> {
  return http.post(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}/request-changes`,
    { ...input, idempotencyKey: input.idempotencyKey ?? key },
    actionOptions(key)
  );
}

export async function markPoNotRequired(
  quotationId: string,
  input: { version?: number; reason: string; idempotencyKey?: string },
  key: string
): Promise<QuotationCommercialContext> {
  return http.post(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}/not-required`,
    { ...input, idempotencyKey: input.idempotencyKey ?? key },
    actionOptions(key)
  );
}

export interface CorrectPurchaseOrderInput {
  version?: number;
  status?: PurchaseOrderStatus;
  poNumber?: string;
  receivedDate?: string;
  expectedReceiptDate?: string;
  poAmountPaise?: number | null;
  customerReference?: string;
  customerContactPerson?: string;
  remarks?: string;
  fileIds?: string[];
  correctionReason: string;
  idempotencyKey?: string;
}

export async function correctPurchaseOrder(
  quotationId: string,
  input: CorrectPurchaseOrderInput,
  key: string
): Promise<QuotationCommercialContext> {
  return http.patch(
    `/purchase-orders/quotation/${encodeURIComponent(quotationId)}/correct`,
    { ...input, idempotencyKey: input.idempotencyKey ?? key },
    actionOptions(key)
  );
}
