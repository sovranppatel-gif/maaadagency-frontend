// Work API client — talks to the real Node/Express + MongoDB backend.

import type { Priority, Work, WorkStatus } from "@/lib/types";
import { http, toQueryString, ApiError } from "../http";

export interface WorkFilters {
  workflowType?: "All" | import("@/lib/types").ExecutionWorkflowType;
  executionFilter?: string;
  search?: string;
  status?: WorkStatus | "All";
  priority?: Priority | "All";
  employeeId?: string | "All";
  leadId?: string;
  page?: number;
  limit?: number;
  sort?: string;
  upcomingOnly?: "true" | "false";
  overdueOnly?: "true" | "false";
  deadlineExtensionStatus?: "PENDING" | "APPROVED" | "REJECTED";
  blockerStatus?: "ACTIVE" | "RESOLVED";
}

export interface WorkStats {
  execution?: Record<string, number>;
  total: number;
  UNASSIGNED: number;
  ASSIGNED: number;
  IN_PROGRESS: number;
  SUBMITTED: number;
  CHANGES_REQUESTED: number;
  APPROVED: number;
  COMPLETED: number;
}

export interface WorkPageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface WorkProgressUpdate {
  progress?: number;
  start?: boolean;
  completedWork?: string;
  nextPlannedActivity?: string;
  progressNote?: string;
  supportingReference?: string;
  blockedReason?: string;
  idempotencyKey?: string;
}

export async function getWorks(filters: WorkFilters = {}): Promise<Work[]> {
  const qs = toQueryString({ ...filters, limit: 100 });
  return http.get<Work[]>(`/works${qs}`);
}

export async function getWorksPage(filters: WorkFilters = {}): Promise<{ works: Work[]; meta: WorkPageMeta }> {
  const response = await http.get<{ data: Work[]; meta: WorkPageMeta }>(
    `/works${toQueryString({ ...filters })}`,
    { withMeta: true, cache: "no-store" }
  );
  return { works: response.data, meta: response.meta };
}

export async function getWorkStats(): Promise<WorkStats> {
  return http.get<WorkStats>("/works/stats", { cache: "no-store" });
}

export async function getWork(id: string): Promise<Work | undefined> {
  try {
    return await http.get<Work>(`/works/${encodeURIComponent(id)}`, { cache: "no-store" });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function createWork(data: Partial<Work>): Promise<Work> {
  return http.post<Work>("/works", {
    ...data,
    employeeId: data.employeeId || undefined,
  });
}

export async function assignWork(id: string, employeeId: string): Promise<Work | undefined> {
  try {
    return await http.post<Work>(`/works/${id}/assign`, { employeeId });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function approveWork(id: string): Promise<Work | undefined> {
  try {
    return await http.post<Work>(`/works/${id}/approve`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return undefined;
    throw err;
  }
}

export async function requestRevision(
  id: string,
  notes: string,
  priority: Priority,
  deadline?: string
): Promise<Work | undefined> {
  try {
    return await http.post<Work>(`/works/${id}/request-changes`, { notes, priority, deadline });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return undefined;
    throw err;
  }
}

export async function markCompleted(id: string): Promise<Work | undefined> {
  try {
    return await http.post<Work>(`/works/${id}/complete`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return undefined;
    throw err;
  }
}

export async function updateWorkProgress(id: string, update: WorkProgressUpdate): Promise<Work | undefined> {
  try {
    return await http.patch<Work>(`/works/${id}/progress`, update);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function submitWork(
  id: string,
  summary: string,
  remarks = "",
  timeSpent = ""
): Promise<Work | undefined> {
  try {
    return await http.post<Work>(`/works/${id}/submit`, { summary, remarks, timeSpent });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return undefined;
    throw err;
  }
}

export async function replaceWorkChecklist(
    id: string,
    checklistProgressEnabled: boolean,
    items: Array<{ id?: string; title: string; description?: string; required: boolean; displayOrder?: number }>
  ): Promise<Work> {
    return http.put<Work>(`/works/${id}/checklist`, { checklistProgressEnabled, items });
}

export async function toggleWorkChecklistItem(id: string, itemId: string, completed: boolean): Promise<Work> {
    return http.patch<Work>(`/works/${id}/checklist/${itemId}`, { completed });
}

export async function reportWorkBlocker(
    id: string,
    data: { category: string; description: string; expectedResolutionDate?: string; supportingReference?: string }
  ): Promise<Work> {
    return http.post<Work>(`/works/${id}/blocker`, data);
}

export async function resolveWorkBlocker(id: string, resolutionNote = ""): Promise<Work> {
    return http.post<Work>(`/works/${id}/blocker/resolve`, { resolutionNote });
}

export async function requestWorkDeadlineExtension(
    id: string,
    data: { requestedDeadline: string; reason: string; supportingNote?: string }
  ): Promise<Work> {
    return http.post<Work>(`/works/${id}/deadline-extension`, data);
}

export async function reviewWorkDeadlineExtension(
    id: string,
    requestId: string,
    data: { decision: "APPROVE" | "REJECT"; reviewNote?: string }
  ): Promise<Work> {
    return http.post<Work>(`/works/${id}/deadline-extension/${requestId}`, data);
}

export async function submitWorkVersion(
    id: string,
    data: {
      summary: string;
      completedDeliverables?: string;
      remarks?: string;
      externalLinks?: Array<{ label?: string; url: string }>;
      fileIds?: string[];
    }
  ): Promise<Work> {
    return http.post<Work>(`/works/${id}/submissions`, data);
}

export async function reviewWorkSubmission(
    id: string,
    data: { submissionId: string; decision: "APPROVE" | "CHANGES_REQUESTED"; feedback?: string }
  ): Promise<Work> {
    return http.post<Work>(`/works/${id}/submissions/review`, data);
}
