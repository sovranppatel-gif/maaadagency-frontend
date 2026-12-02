import type {
  CommunicationSettingsData,
  CommunicationStatus,
  EmailJobRecord,
  EmailTemplateRecord,
} from "@/lib/types";
import { http, toQueryString } from "../http";

export async function getCommunicationStatus(): Promise<CommunicationStatus> {
  return http.get<CommunicationStatus>("/communications/status", { cache: "no-store" });
}

export async function getAdminCommunicationSettings(): Promise<CommunicationSettingsData> {
  return http.get<CommunicationSettingsData>("/communications/settings", { cache: "no-store" });
}

export async function updateCommunicationSettings(
  patch: Partial<CommunicationSettingsData["config"]>
): Promise<{ config: CommunicationSettingsData["config"] }> {
  return http.patch("/communications/settings", patch);
}

export async function sendTestEmail(payload: {
  recipientEmail: string;
  templateKey: string;
}): Promise<EmailJobRecord> {
  return http.post<EmailJobRecord>("/communications/test-email", payload);
}

export async function triggerScheduledCommunications(): Promise<{
  scanned: { skipped: boolean; reason?: string; queued: number };
  processedCount: number;
}> {
  return http.post("/communications/cron/trigger");
}

export async function listEmailTemplates(): Promise<EmailTemplateRecord[]> {
  return http.get<EmailTemplateRecord[]>("/communications/templates", { cache: "no-store" });
}

export async function updateEmailTemplate(
  key: string,
  payload: Partial<Pick<EmailTemplateRecord, "name" | "subject" | "htmlBody" | "textBody" | "active">>
): Promise<EmailTemplateRecord> {
  return http.patch<EmailTemplateRecord>(`/communications/templates/${key}`, payload);
}

export async function resetEmailTemplate(key: string): Promise<EmailTemplateRecord> {
  return http.post<EmailTemplateRecord>(`/communications/templates/${key}/reset`);
}

export async function previewEmailTemplate(
  key: string,
  variables?: Record<string, unknown>
): Promise<{ key: string; version: number; subject: string; htmlBody: string; textBody: string; allowedVariables: string[] }> {
  return http.post(`/communications/templates/${key}/preview`, { variables });
}

export async function listEmailJobs(filters: {
  page?: number;
  limit?: number;
  status?: string;
  category?: string;
  search?: string;
  leadId?: string;
  quotationId?: string;
  workId?: string;
  paymentId?: string;
} = {}): Promise<{
  items: EmailJobRecord[];
  meta: { page: number; limit: number; total: number; totalPages: number; summary?: Record<string, number> };
}> {
  const qs = toQueryString(filters);
  const res = await http.get<{
    data: EmailJobRecord[];
    meta: { page: number; limit: number; total: number; totalPages: number; summary?: Record<string, number> };
  }>(`/communications/emails${qs}`, { withMeta: true, cache: "no-store" });
  return { items: res.data, meta: res.meta };
}

export async function approveEmailJob(id: string): Promise<EmailJobRecord> {
  return http.post<EmailJobRecord>(`/communications/emails/${id}/approve`);
}

export async function cancelEmailJob(id: string): Promise<EmailJobRecord> {
  return http.post<EmailJobRecord>(`/communications/emails/${id}/cancel`);
}

export async function retryEmailJob(id: string): Promise<EmailJobRecord> {
  return http.post<EmailJobRecord>(`/communications/emails/${id}/retry`);
}

export async function listEmailSuppressions(): Promise<
  Array<{ email: string; reason: string; source: string; updatedAt: string }>
> {
  return http.get("/communications/suppressions", { cache: "no-store" });
}

export async function addEmailSuppression(email: string, reason = "OPT_OUT") {
  return http.post("/communications/suppressions", { email, reason });
}

export async function removeEmailSuppression(email: string) {
  return http.del(`/communications/suppressions/${encodeURIComponent(email)}`);
}

export async function sendQuotationViaEmail(
  quotationId: string,
  payload: {
    recipientEmail?: string;
    subject?: string;
    message?: string;
    attachPdf?: boolean;
  }
): Promise<{ quotationId: string; status: string; emailJob: EmailJobRecord }> {
  return http.post(`/communications/quotations/${quotationId}/send-email`, payload);
}

export async function notifyWorkCustomer(
  workId: string,
  payload: {
    recipientEmail?: string;
    templateKey?: "WORK_ORDER_STARTED" | "PROJECT_PROGRESS_UPDATE" | "WORK_MILESTONE_COMPLETED" | "WORK_COMPLETION";
    message?: string;
  }
): Promise<{ approvalRequired: boolean; emailJob: EmailJobRecord | null }> {
  return http.post(`/communications/works/${workId}/notify-customer`, payload);
}
