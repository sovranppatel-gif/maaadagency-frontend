import { http, toQueryString } from "../http";

export type ReportType =
  | "leads"
  | "quotations"
  | "work"
  | "payments"
  | "promises"
  | "invoices"
  | "client-balances"
  | "employee-performance"
  | "feedback"
  | "complaints";

export async function downloadReport(
  reportType: ReportType,
  format: "csv" | "xlsx",
  filters: {
    from?: string;
    to?: string;
    search?: string;
    status?: string;
    clientId?: string;
    employeeId?: string;
  } = {}
): Promise<Blob> {
  const query = toQueryString({ ...filters, format });
  return http.getBlob(`/reports/${reportType}${query}`, { cache: "no-store" });
}
