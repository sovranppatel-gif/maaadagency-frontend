import type {
  AgencyBillingSettings,
  BillLineItem,
  BillTaxMode,
  EmailJobRecord,
  FinalBillItem,
} from "@/lib/types";
import { http, toQueryString } from "../http";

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

export interface InvoiceListItem extends FinalBillItem {
  clientName: string;
  creditNotesPaise: number;
  adjustedTotalPaise: number;
  overdueAmountPaise: number;
  workMissing?: boolean;
}

export interface InvoiceSummary {
  totalInvoices: number;
  pendingApproval: number;
  issuedInvoices: number;
  invoiceValuePaise: number;
  verifiedPaidPaise: number;
  outstandingBalancePaise: number;
}

export interface InvoiceDetailResponse {
  invoice: InvoiceListItem;
  work: {
    code: string;
    title: string;
    service: string;
    status: string;
    deadline?: string;
  } | null;
  client: {
    name: string;
    company?: string;
    email?: string;
    phone?: string;
  } | null;
  quotation: { quotationNumber: string; version: number; status: string } | null;
  paymentHistory: Array<{
    id: string;
    code: string;
    milestone: string;
    amountDuePaise: number;
    dueDate?: string;
    transactions: Array<{
      id: string;
      entryType: "PAYMENT" | "REVERSAL";
      amountPaise: number;
      paymentDate?: string;
      paymentMethod: string;
      referenceId?: string;
      verificationStatus: string;
      verifiedByName?: string;
      verifiedAt?: string;
      notes?: string;
    }>;
    auditHistory: Array<{ action: string; actorName?: string; note?: string; at?: string }>;
  }>;
}

export async function listFinalBills(filters: {
  page?: number;
  limit?: number;
  search?: string;
  clientId?: string;
  status?: string;
  paymentStatus?: string;
  from?: string;
  to?: string;
} = {}): Promise<{ items: InvoiceListItem[]; summary: InvoiceSummary; meta: { page: number; limit: number; total: number; totalPages: number } }> {
  const res = await http.get<{
    data: { items: InvoiceListItem[]; summary: InvoiceSummary };
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>(`/bills${toQueryString(filters)}`, { withMeta: true, cache: "no-store" });
  return { ...res.data, meta: res.meta };
}

export async function getFinalBill(id: string): Promise<InvoiceDetailResponse> {
  return http.get<InvoiceDetailResponse>(`/bills/${encodeURIComponent(id)}`, { cache: "no-store" });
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

export async function uploadAgencyBillingLogo(
  file: File
): Promise<{ settings: AgencyBillingSettings; missingTaxFields: string[] }> {
  const form = new FormData();
  form.append("logo", file);
  return http.post("/bills/billing-logo", form);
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
