// Lead API client — talks to the real Node/Express + MongoDB backend.
// Function names and signatures match what the dashboard components expect.

import type { Lead, LeadQuality, LeadSource, LeadStatus, Priority } from "@/lib/types";
import { http, toQueryString, ApiError } from "../http";

export interface LeadFilters {
  search?: string;
  service?: string;
  status?: LeadStatus | "All";
  priority?: Priority | "All";
  quality?: LeadQuality | "UNCLASSIFIED" | "All";
  employeeId?: string | "All";
  source?: string | "All";
  creationSource?: string | "All";
  createdByEmployeeId?: string | "All";
  createdByMe?: "true" | "false";
  unassigned?: "true" | "false";
  qualified?: "true" | "false";
}

export interface LeadPageFilters extends LeadFilters {
  page?: number;
  limit?: number;
  sort?: string;
}

export interface LeadStats {
  total: number;
  new: number;
  assigned: number;
  inProgress: number;
  converted: number;
  employeeCreated?: number;
  unassigned?: number;
  qualified?: number;
  createdByMe?: number;
  byStatus: Partial<Record<LeadStatus, number>>;
  byQuality?: Partial<Record<LeadQuality | "UNCLASSIFIED", number>>;
}

export interface LeadPageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface LeadInput {
  clientName?: string;
  contactPersonName?: string;
  phone: string;
  alternatePhone?: string;
  company?: string;
  email?: string;
  service: string;
  requirement: string;
  description?: string;
  quantitySizeDimensions?: string;
  budget?: string;
  locationAddress?: string;
  preferredContactTime?: string;
  notes?: string;
  source: LeadSource;
  assignedEmployeeId?: string;
  priority: Priority;
  quality?: LeadQuality | null;
  enquiryDate?: string;
  deadline?: string;
  internalRemarks?: string;
}

export async function getLeads(filters: LeadFilters = {}): Promise<Lead[]> {
  const qs = toQueryString({ ...filters, limit: 100 });
  return http.get<Lead[]>(`/leads${qs}`, { cache: "no-store" });
}

export async function getLeadsPage(filters: LeadPageFilters = {}): Promise<{ leads: Lead[]; meta: LeadPageMeta }> {
  const response = await http.get<{ data: Lead[]; meta: LeadPageMeta }>(
    `/leads${toQueryString({ ...filters })}`,
    { withMeta: true, cache: "no-store" }
  );
  return { leads: response.data, meta: response.meta };
}

export async function getLeadStats(): Promise<LeadStats> {
  return http.get<LeadStats>("/leads/stats", { cache: "no-store" });
}

export async function getLead(id: string): Promise<Lead | undefined> {
  try {
    return await http.get<Lead>(`/leads/${encodeURIComponent(id)}`, { cache: "no-store" });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function assignLead(id: string, employeeId: string, reason?: string): Promise<Lead | undefined> {
  try {
    return await http.post<Lead>(`/leads/${id}/assign`, { employeeId, ...(reason ? { reason } : {}) });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function updateLeadStatus(id: string, status: LeadStatus): Promise<Lead> {
  return http.patch<Lead>(`/leads/${encodeURIComponent(id)}/status`, { status });
}

export async function updateLeadQuality(id: string, quality: LeadQuality, reason?: string): Promise<Lead> {
  return http.patch<Lead>(`/leads/${encodeURIComponent(id)}/quality`, {
    quality,
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
}

export async function createLead(data: LeadInput, idempotencyKey?: string): Promise<Lead> {
  return http.post<Lead>("/leads", data, {
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
}

export async function createLeadWithMeta(
  data: LeadInput,
  idempotencyKey?: string
): Promise<{ lead: Lead; warnings: string[] }> {
  const response = await http.post<{ data: Lead; meta?: { warnings?: string[] } }>("/leads", data, {
    withMeta: true,
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
  return { lead: response.data, warnings: response.meta?.warnings ?? [] };
}

export interface EmployeeLeadUpdateInput {
  contactPersonName?: string;
  alternatePhone?: string;
  company?: string;
  email?: string;
  service?: string;
  requirement?: string;
  description?: string;
  quantitySizeDimensions?: string;
  locationAddress?: string;
  preferredContactTime?: string;
  notes?: string;
}

export async function updateLead(id: string, data: Partial<LeadInput> | EmployeeLeadUpdateInput): Promise<Lead> {
  return http.patch<Lead>(`/leads/${encodeURIComponent(id)}`, data);
}

export type DealClosureReasonCategory =
  | "Price too high"
  | "Competitor selected"
  | "Budget unavailable"
  | "Requirement cancelled"
  | "Not interested"
  | "Other";

export async function requestLeadDealClosure(
  id: string,
  input: { quotationId?: string; reasonCategory: DealClosureReasonCategory; reason: string }
): Promise<Lead> {
  return http.post<Lead>(`/leads/${encodeURIComponent(id)}/deal-closure/request`, input);
}

export async function reviewLeadDealClosure(
  id: string,
  input: { action: "APPROVE" | "REJECT"; note?: string }
): Promise<Lead> {
  return http.post<Lead>(`/leads/${encodeURIComponent(id)}/deal-closure/review`, input);
}

export async function reopenLeadDeal(id: string, note?: string): Promise<Lead> {
  return http.post<Lead>(`/leads/${encodeURIComponent(id)}/deal-closure/reopen`, { note: note ?? "" });
}

export async function deleteLead(id: string): Promise<boolean> {
  try {
    const res = await http.del<{ id: string; deleted: boolean }>(`/leads/${id}`);
    return Boolean(res?.deleted);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return false;
    throw err;
  }
}
