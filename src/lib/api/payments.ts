import type {
  PaymentMethod,
  PaymentDashboardData,
  PaymentDashboardStatus,
  PendingPaymentTransaction,
  PaymentPromiseItem,
  PaymentRecordItem,
  PaymentStatus,
  PaymentSummary,
  PromiseStatus,
  WorkPaymentLedger,
} from "@/lib/types";
import { http, toQueryString } from "../http";

export async function getPaymentDashboard(filters: {
  page?: number;
  limit?: number;
  year?: number;
  search?: string;
  clientId?: string;
  workStatus?: string;
  paymentStatus?: PaymentDashboardStatus;
  overdueOnly?: boolean;
  pendingVerificationOnly?: boolean;
  from?: string;
  to?: string;
  sort?: string;
} = {}): Promise<PaymentDashboardData> {
  return http.get<PaymentDashboardData>(`/payments/dashboard${toQueryString(filters)}`, {
    cache: "no-store",
  });
}

export async function listPayments(filters: {
  page?: number;
  limit?: number;
  status?: PaymentStatus | "All";
  search?: string;
  workId?: string;
  quotationId?: string;
  clientId?: string;
} = {}): Promise<{
  items: PaymentRecordItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  const qs = toQueryString(filters);
  const res = await http.get<{
    data: PaymentRecordItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>(`/payments${qs}`, { withMeta: true, cache: "no-store" });
  return { items: res.data, meta: res.meta };
}

export async function getPaymentSummary(): Promise<PaymentSummary> {
  return http.get<PaymentSummary>("/payments/summary", { cache: "no-store" });
}

export async function createPaymentRecord(payload: {
  workId?: string;
  quotationId?: string;
  leadId?: string;
  clientId?: string;
  paymentMilestone: string;
  amountDuePaise: number;
  dueDate?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  sendRequestEmail?: boolean;
}): Promise<PaymentRecordItem> {
  return http.post<PaymentRecordItem>("/payments", payload);
}

export async function updatePaymentRecord(
  id: string,
  payload: {
    dueDate?: string;
    notes?: string;
  }
): Promise<PaymentRecordItem> {
  return http.patch<PaymentRecordItem>(`/payments/${id}`, payload);
}

export async function requestPaymentReminder(
  id: string,
  message?: string
): Promise<{ payment: PaymentRecordItem; approvalRequired: boolean }> {
  return http.post(`/payments/${id}/request-reminder`, { message });
}

export async function getWorkPaymentLedger(workId: string): Promise<WorkPaymentLedger> {
  return http.get<WorkPaymentLedger>(`/payments/work/${encodeURIComponent(workId)}`, {
    cache: "no-store",
  });
}

export async function recordPaymentTransaction(
  paymentId: string,
  payload: {
    amountPaise: number;
    paymentType?: "ADVANCE" | "PARTIAL" | "FINAL";
    paymentDate?: string;
    paymentMethod: PaymentMethod;
    referenceId?: string;
    proofName?: string;
    proofReference?: string;
    proofAssetId?: string;
    notes?: string;
    linkedPromiseId?: string;
    verifyNow?: boolean;
    sendReceiptEmail?: boolean;
    idempotencyKey: string;
  }
): Promise<PaymentRecordItem> {
  return http.post<PaymentRecordItem>(`/payments/${paymentId}/transactions`, payload);
}

export async function verifyPaymentTransaction(
  paymentId: string,
  txId: string,
  payload: {
    decision: "VERIFY" | "REJECT";
    rejectionReason?: string;
    linkedPromiseId?: string;
    sendReceiptEmail?: boolean;
  }
): Promise<PaymentRecordItem> {
  return http.post<PaymentRecordItem>(`/payments/${paymentId}/transactions/${txId}/verify`, payload);
}

export async function listPendingPaymentTransactions(page = 1): Promise<{
  items: PendingPaymentTransaction[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  const result = await http.get<{
    data: PendingPaymentTransaction[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>(`/payments/pending-transactions?page=${page}&limit=25`, { withMeta: true, cache: "no-store" });
  return { items: result.data, meta: result.meta };
}

export async function uploadPaymentProof(workId: string, file: File): Promise<{ id: string; name: string; mimeType: string; url: string }> {
  const form = new FormData();
  form.append("proof", file);
  return http.post(`/payments/work/${encodeURIComponent(workId)}/proofs`, form);
}

export async function downloadPaymentProof(id: string): Promise<Blob> {
  return http.getBlob(`/files/${encodeURIComponent(id)}/download`, { cache: "no-store" });
}

export async function recordWorkPaymentTransaction(
  workId: string,
  payload: Parameters<typeof recordPaymentTransaction>[1]
): Promise<PaymentRecordItem> {
  return http.post<PaymentRecordItem>(
    `/payments/work/${encodeURIComponent(workId)}/transactions`,
    payload
  );
}

export async function reversePaymentTransaction(
  paymentId: string,
  txId: string,
  payload: { amountPaise: number; reason: string; idempotencyKey: string }
): Promise<PaymentRecordItem> {
  return http.post<PaymentRecordItem>(
    `/payments/${paymentId}/transactions/${txId}/reverse`,
    payload
  );
}

export async function updatePaymentMilestone(
  paymentId: string,
  payload: {
    paymentMilestone?: string;
    amountDuePaise?: number;
    dueDate?: string;
    notes?: string;
    status?: "CANCELLED";
  }
): Promise<PaymentRecordItem> {
  return http.patch<PaymentRecordItem>(`/payments/${paymentId}/milestone`, payload);
}

export async function createPaymentPromise(payload: {
  workId: string;
  promisedAmountPaise: number;
  promisedDate: string;
  customerStatement: string;
  nextFollowUpDate?: string;
  remarks?: string;
  idempotencyKey?: string;
}): Promise<PaymentPromiseItem> {
  return http.post<PaymentPromiseItem>("/payments/promises", payload);
}

export async function updatePaymentPromise(
  promiseId: string,
  payload: {
    status?: PromiseStatus;
    promisedAmountPaise?: number;
    fulfilledAmountPaise?: number;
    promisedDate?: string;
    nextFollowUpDate?: string;
    customerStatement?: string;
    remarks?: string;
  }
): Promise<PaymentPromiseItem> {
  return http.patch<PaymentPromiseItem>(`/payments/promises/${promiseId}`, payload);
}
