import type {
  AgencyBillingSettings,
  BillLineItem,
  BillTaxMode,
  EmailJobRecord,
  FinalBillItem,
} from "@/lib/types";
import { http } from "../http";

export interface WorkFinalBillResponse {
  accessLevel: "ADMIN" | "EXECUTION" | "SALES_READONLY";
  bill: FinalBillItem | null;
  missingTaxFields: string[];
  suggestedDraft: {
    workId: string;
    workCode: string;
    quotationNumber: string;
    quotationVersion: number;
    taxMode: BillTaxMode;
    servicePeriod: string;
    paymentTerms: string;
    agencyDetails: AgencyBillingSettings;
    customerDetails: {
      name: string;
      company?: string;
      billingAddress?: string;
      gstin?: string;
      email?: string;
      phone?: string;
    };
    lineItems: BillLineItem[];
    totals: {
      subtotalPaise: number;
      discountPaise: number;
      taxPaise: number;
      cgstPaise: number;
      sgstPaise: number;
      igstPaise: number;
      grandTotalPaise: number;
    };
    verifiedPaidPaise: number;
    outstandingBalancePaise: number;
    paymentStatusLabel: "UNPAID" | "PARTIALLY_PAID" | "FULLY_PAID";
  } | null;
}

export async function getAgencyBillingSettings(): Promise<{
  settings: AgencyBillingSettings;
  missingTaxFields: string[];
}> {
  return http.get("/bills/billing-settings", { cache: "no-store" });
}

export async function updateAgencyBillingSettings(
  payload: Partial<AgencyBillingSettings>
): Promise<{ settings: AgencyBillingSettings; missingTaxFields: string[] }> {
  return http.patch("/bills/billing-settings", payload);
}

export async function getWorkFinalBill(workId: string): Promise<WorkFinalBillResponse> {
  return http.get<WorkFinalBillResponse>(`/bills/work/${encodeURIComponent(workId)}`, {
    cache: "no-store",
  });
}

export async function upsertFinalBill(payload: {
  workId: string;
  issueDate?: string;
  servicePeriod?: string;
  paymentTerms?: string;
  notes?: string;
  taxMode: BillTaxMode;
  customerBillingAddress?: string;
  customerGstin?: string;
  lineItems: BillLineItem[];
}): Promise<FinalBillItem> {
  return http.post<FinalBillItem>("/bills", payload);
}

export async function submitFinalBill(id: string, idempotencyKey?: string): Promise<FinalBillItem> {
  return http.post<FinalBillItem>(`/bills/${id}/submit`, { idempotencyKey });
}

export async function approveFinalBill(id: string, note?: string): Promise<FinalBillItem> {
  return http.post<FinalBillItem>(`/bills/${id}/approve`, { note });
}

export async function requestFinalBillChanges(id: string, note: string): Promise<FinalBillItem> {
  return http.post<FinalBillItem>(`/bills/${id}/request-changes`, { note });
}

export async function issueFinalBill(
  id: string,
  payload: { authorizeEmployeeSend?: boolean; idempotencyKey?: string } = {}
): Promise<FinalBillItem> {
  return http.post<FinalBillItem>(`/bills/${id}/issue`, payload);
}

export async function addBillCreditNote(
  id: string,
  payload: { amountPaise: number; reason: string; idempotencyKey?: string }
): Promise<FinalBillItem> {
  return http.post<FinalBillItem>(`/bills/${id}/credit-note`, payload);
}

export async function getFinalBillPdfBlob(id: string): Promise<Blob> {
  return http.getBlob(`/bills/${id}/pdf`, { cache: "no-store" });
}

export async function sendFinalBillEmail(
  id: string,
  payload: {
    recipientEmail?: string;
    subject?: string;
    message?: string;
    idempotencyKey?: string;
  }
): Promise<{ bill: FinalBillItem; emailJob: EmailJobRecord }> {
  return http.post(`/bills/${id}/send-email`, payload);
}
