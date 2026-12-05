import { http, toQueryString } from "../http";

export type ReceiptStatus = "ISSUED" | "PARTIALLY_REVERSED" | "REVERSED";

export interface PaymentReceiptItem {
  id: string;
  receiptNumber: string;
  paymentRecordId: string;
  paymentTransactionId: string;
  clientName: string;
  workCode?: string;
  invoiceNumber?: string;
  amountPaise: number;
  paymentMethod: string;
  paymentDate: string;
  referenceId?: string;
  verifiedByName?: string;
  verifiedAt: string;
  issuedByName: string;
  issuedAt: string;
  status: ReceiptStatus;
  reversedAmountPaise: number;
}

export interface EligiblePaymentTransaction {
  paymentRecordId: string;
  paymentCode: string;
  transactionId: string;
  clientName: string;
  workCode?: string;
  amountPaise: number;
  paymentDate: string;
  paymentMethod: string;
  referenceId?: string;
  verifiedAt?: string;
}

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export async function listReceipts(filters: {
  page?: number;
  limit?: number;
  search?: string;
  status?: ReceiptStatus;
} = {}): Promise<{ items: PaymentReceiptItem[]; meta: PageMeta }> {
  const res = await http.get<{ data: PaymentReceiptItem[]; meta: PageMeta }>(
    `/receipts${toQueryString(filters)}`,
    { withMeta: true, cache: "no-store" }
  );
  return { items: res.data, meta: res.meta };
}

export async function listEligibleReceipts(filters: {
  page?: number;
  limit?: number;
  search?: string;
} = {}): Promise<{ items: EligiblePaymentTransaction[]; meta: PageMeta }> {
  const res = await http.get<{ data: EligiblePaymentTransaction[]; meta: PageMeta }>(
    `/receipts/eligible${toQueryString(filters)}`,
    { withMeta: true, cache: "no-store" }
  );
  return { items: res.data, meta: res.meta };
}

export async function issuePaymentReceipt(
  paymentRecordId: string,
  transactionId: string
): Promise<PaymentReceiptItem> {
  return http.post<PaymentReceiptItem>(
    `/receipts/${encodeURIComponent(paymentRecordId)}/${encodeURIComponent(transactionId)}/issue`
  );
}

export async function getPaymentReceipt(id: string): Promise<PaymentReceiptItem> {
  return http.get<PaymentReceiptItem>(`/receipts/${encodeURIComponent(id)}`, { cache: "no-store" });
}

export async function getPaymentReceiptPdf(id: string): Promise<Blob> {
  return http.getBlob(`/receipts/${encodeURIComponent(id)}/pdf`, { cache: "no-store" });
}
