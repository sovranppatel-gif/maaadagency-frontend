import type { PaymentMethod, PaymentRecordItem, PaymentStatus, PaymentSummary } from "@/lib/types";
import { http, toQueryString } from "../http";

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
    amountReceivedPaise?: number;
    paymentDate?: string;
    paymentMethod?: PaymentMethod;
    referenceId?: string;
    dueDate?: string;
    status?: PaymentStatus;
    notes?: string;
    verifyPayment?: boolean;
    sendReceiptEmail?: boolean;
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
