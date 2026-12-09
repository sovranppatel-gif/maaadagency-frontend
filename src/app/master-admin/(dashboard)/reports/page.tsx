"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { downloadReport, type ReportType } from "@/lib/api/reports";

const REPORTS: Array<{ type: ReportType; title: string; description: string }> = [
  { type:"feedback", title:"Post-delivery feedback", description:"Actual call outcomes, optional customer ratings, service interest and generated leads." },
  { type:"complaints", title:"Complaint resolution", description:"Assigned responsibility, categories, deadlines, resolution and closure history." },
  { type: "leads", title: "Lead register", description: "Source, service, workflow status, owner, and created date." },
  { type: "quotations", title: "Quotation pipeline", description: "Version, approval/customer decision state, value, and expiry." },
  { type: "work", title: "Work orders", description: "Assignments, status, progress, and delivery dates." },
  { type: "payments", title: "Payment transactions", description: "Verified, pending, rejected, and reversal entries." },
  { type: "promises", title: "Payment promises", description: "Promised dates, fulfilment, remaining value, and follow-up." },
  { type: "invoices", title: "Invoices & credit notes", description: "Invoice totals, credits, verified payments, and balances." },
  { type: "client-balances", title: "Client balances", description: "Contract value, receivables, overdue dues, and promise counts." },
  { type: "employee-performance", title: "Employee performance", description: "Completed work orders and average completion days." },
];

export default function ReportsPage() {
  const [selected, setSelected] = useState<ReportType>("client-balances");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [clientId, setClientId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [loadingFormat, setLoadingFormat] = useState<"csv" | "xlsx" | "">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function exportReport(format: "csv" | "xlsx") {
    setLoadingFormat(format);
    setError("");
    setNotice("");
    try {
      const blob = await downloadReport(selected, format, {
        from: from || undefined,
        to: to || undefined,
        search: search.trim() || undefined,
        status: status.trim() || undefined,
        clientId: clientId.trim() || undefined,
        employeeId: employeeId.trim() || undefined,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `maaad-crm-${selected}-${new Date().toISOString().slice(0, 10)}.${format}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${REPORTS.find((report) => report.type === selected)?.title} export downloaded.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not export this report.");
    } finally {
      setLoadingFormat("");
    }
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-control border border-success/20 bg-success-soft px-4 py-3 text-sm text-success">{notice}</p>}
      <Card>
        <CardHeader title="Reports center" subtitle="Exports are generated from live database records, capped at 10,000 rows, and protect spreadsheet cells against formula injection." />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {REPORTS.map((report) => <button key={report.type} type="button" onClick={() => setSelected(report.type)} aria-pressed={selected === report.type} className={`rounded-control border p-4 text-left transition-colors ${selected === report.type ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-2"}`}>
            <p className="font-semibold">{report.title}</p><p className="mt-1 text-xs text-muted">{report.description}</p>
          </button>)}
        </div>
      </Card>

      <Card>
        <CardHeader title="Report filters" subtitle={`Selected report: ${REPORTS.find((report) => report.type === selected)?.title}`} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-xs font-semibold text-muted">Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Client, code, reference…" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">Status<input value={status} onChange={(event) => setStatus(event.target.value)} placeholder="Optional exact status" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">Client ID (optional)<input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="Mongo client ID" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">Employee ID (optional)<input value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} placeholder="Mongo employee ID" className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
          <label className="text-xs font-semibold text-muted">To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm text-fg" /></label>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" disabled={Boolean(loadingFormat)} onClick={() => void exportReport("csv")} className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg disabled:opacity-50"><FileText className="h-4 w-4" />{loadingFormat === "csv" ? "Preparing CSV…" : "Download CSV"}</button>
          <button type="button" disabled={Boolean(loadingFormat)} onClick={() => void exportReport("xlsx")} className="inline-flex items-center gap-2 rounded-control border border-border px-4 py-2.5 text-sm font-semibold hover:bg-surface-2 disabled:opacity-50"><FileSpreadsheet className="h-4 w-4" />{loadingFormat === "xlsx" ? "Preparing workbook…" : "Download Excel"}</button>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Download className="h-3.5 w-3.5" />Client balance reports show current balances; transaction/date reports use the selected period.</p>
      </Card>
    </div>
  );
}
