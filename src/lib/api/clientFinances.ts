import { http, toQueryString } from "../http";

export type ClientFinanceRisk = "OVERDUE" | "FOLLOW_UP" | "OUTSTANDING" | "CLEAR";

export interface ClientFinanceSummary {
  clientId: string;
  clientCode: string;
  clientName: string;
  contactName: string;
  company: string;
  email: string;
  phone: string;
  totalContractValuePaise: number;
  totalBilledPaise: number;
  invoiceOutstandingPaise: number;
  verifiedReceivedPaise: number;
  pendingVerificationPaise: number;
  outstandingBalancePaise: number;
  overdueAmountPaise: number;
  openPromiseAmountPaise: number;
  openPromiseCount: number;
  worksCount: number;
  invoicesCount: number;
  nextDueDate: string | null;
  lastActivityAt: string;
  riskStatus: ClientFinanceRisk;
}

export interface ClientFinanceListSummary {
  clientCount: number;
  contractValuePaise: number;
  verifiedReceivedPaise: number;
  pendingVerificationPaise: number;
  outstandingBalancePaise: number;
  overdueAmountPaise: number;
  overdueClientCount: number;
  promiseCount: number;
}

export interface ClientFinanceWork {
  workId: string;
  workCode: string;
  title: string;
  service: string;
  status: string;
  contractValuePaise: number;
  contractValueSource: string;
  verifiedReceivedPaise: number;
  pendingVerificationPaise: number;
  outstandingBalancePaise: number;
  overdueAmountPaise: number;
  nextDuePayment: { dueDate?: string; remainingPaise: number; paymentMilestone: string } | null;
  finalBill: {
    id: string;
    code: string;
    invoiceNumber: string;
    status: string;
    totalPaise: number;
    outstandingBalancePaise: number;
  } | null;
}

export interface ClientFinancePayment {
  id: string;
  code: string;
  workId: string;
  workCode: string;
  milestone: string;
  amountDuePaise: number;
  amountReceivedPaise: number;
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
}

export interface ClientFinanceInvoice {
  id: string;
  code: string;
  invoiceNumber: string;
  workId: string;
  workCode: string;
  status: string;
  issueDate: string;
  totalPaise: number;
  creditNotesPaise: number;
  outstandingBalancePaise: number;
  creditNotes: Array<{ noteNumber: string; amountPaise: number; reason: string; issuedAt: string }>;
}

export interface ClientFinancePromise {
  id: string;
  code: string;
  workId: string;
  workCode: string;
  promisedAmountPaise: number;
  fulfilledAmountPaise: number;
  promisedDate: string;
  customerStatement: string;
  nextFollowUpDate?: string;
  remarks?: string;
  status: string;
  recordedByName: string;
  reviewedByName?: string;
  createdAt: string;
}

export interface ClientFinanceDetail {
  client: { id: string; code: string; name: string; company: string; email: string; phone: string; createdAt: string };
  account: ClientFinanceSummary & { works: ClientFinanceWork[] };
  works: ClientFinanceWork[];
  invoices: ClientFinanceInvoice[];
  payments: ClientFinancePayment[];
  promises: ClientFinancePromise[];
}

export interface FinanceReminder {
  type: "OVERDUE_PAYMENT" | "PROMISE_FOLLOW_UP";
  promiseId?: string;
  clientId: string;
  clientName: string;
  workId: string;
  workCode: string;
  amountPaise: number;
  dueDate: string | null;
}

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export async function listClientFinanceAccounts(filters: {
  page?: number;
  limit?: number;
  search?: string;
  status?: ClientFinanceRisk;
  overdueOnly?: boolean;
  outstandingOnly?: boolean;
  sort?: string;
} = {}): Promise<{ items: ClientFinanceSummary[]; summary: ClientFinanceListSummary; meta: PageMeta }> {
  const res = await http.get<{
    data: { items: ClientFinanceSummary[]; summary: ClientFinanceListSummary };
    meta: PageMeta;
  }>(`/client-finances${toQueryString(filters)}`, { withMeta: true, cache: "no-store" });
  return { ...res.data, meta: res.meta };
}

export async function getClientFinanceAccount(clientId: string): Promise<ClientFinanceDetail> {
  return http.get<ClientFinanceDetail>(`/client-finances/${encodeURIComponent(clientId)}`, { cache: "no-store" });
}

export async function listFinanceReminders(): Promise<FinanceReminder[]> {
  return http.get<FinanceReminder[]>("/client-finances/reminders", { cache: "no-store" });
}

export async function downloadClientStatement(clientId: string, format: "csv" | "pdf"): Promise<Blob> {
  return http.getBlob(
    `/client-finances/${encodeURIComponent(clientId)}/statement?format=${format}`,
    { cache: "no-store" }
  );
}
