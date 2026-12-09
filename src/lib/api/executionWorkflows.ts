import type {
  DisplayLocation,
  ExecutionWorkflowType,
  OperationalAssignment,
  PrintingItem,
  Work,
} from "@/lib/types";
import { http, toQueryString } from "../http";

export interface ExecutionWorkflowTemplate {
  id: string;
  name: string;
  description: string;
  workflowType: ExecutionWorkflowType;
  version: number;
  isDefault: boolean;
  isActive: boolean;
  stages: Array<{
    id?: string;
    key: string;
    name: string;
    order: number;
    instructions?: string;
    required: boolean;
    evidenceRequired: boolean;
    approvalRequired: boolean;
    dependsOn: string[];
  }>;
}

export interface ExecutionOverview {
  workflow: Work["executionWorkflow"];
  summary: Work["executionSummary"];
  printingItems: PrintingItem[];
  designRevisions: NonNullable<Work["designRevisions"]>;
  displayLocations: DisplayLocation[];
  operationalAssignments: OperationalAssignment[];
}

export async function getExecutionTemplates(activeOnly = true): Promise<ExecutionWorkflowTemplate[]> {
  return http.get<ExecutionWorkflowTemplate[]>(`/execution-workflows/templates${toQueryString({ activeOnly: String(activeOnly) })}`);
}

export async function createExecutionTemplate(
  input: Pick<ExecutionWorkflowTemplate, "name" | "description" | "workflowType" | "stages">
): Promise<ExecutionWorkflowTemplate> {
  return http.post<ExecutionWorkflowTemplate>("/execution-workflows/templates", input);
}

export async function updateExecutionTemplate(
  id: string,
  input: Partial<Pick<ExecutionWorkflowTemplate, "name" | "description" | "workflowType" | "isActive" | "stages">>
): Promise<ExecutionWorkflowTemplate> {
  return http.patch<ExecutionWorkflowTemplate>(`/execution-workflows/templates/${encodeURIComponent(id)}`, input);
}

export async function updateServiceWorkflow(serviceId: string, workflowTemplateId: string): Promise<void> {
  await http.patch(`/services/${encodeURIComponent(serviceId)}`, { workflowTemplateId });
}

export async function getWorkExecution(workId: string): Promise<ExecutionOverview> {
  return http.get<ExecutionOverview>(`/works/${encodeURIComponent(workId)}/execution`, { cache: "no-store" });
}

export async function applyWorkExecutionTemplate(workId: string, templateId: string): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/execution/apply-template`, { templateId });
}

export async function setOperationalAssignments(workId: string, assignments: OperationalAssignment[]): Promise<Work> {
  return http.put<Work>(`/works/${encodeURIComponent(workId)}/execution/responsibilities`, {
    assignments: assignments.map(({ employeeId, scope, scopeId }) => ({ employeeId, scope, scopeId: scopeId || "" })),
  });
}

export async function updateExecutionStage(
  workId: string,
  stageId: string,
  action: "START" | "SUBMIT" | "APPROVE" | "REQUEST_CHANGES",
  note = ""
): Promise<Work> {
  return http.patch<Work>(`/works/${encodeURIComponent(workId)}/execution/stages/${encodeURIComponent(stageId)}`, { action, note });
}

export async function addPrintingItem(
  workId: string,
  item: Omit<PrintingItem, "id" | "printedQuantity" | "acceptedQuantity" | "rejectedQuantity" | "productionHistory">
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/printing/items`, item);
}

export async function recordPrintingProduction(
  workId: string,
  itemId: string,
  input: { printedDelta: number; acceptedDelta: number; rejectedDelta: number; reprint?: boolean; reason?: string; note?: string; idempotencyKey: string }
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/printing/items/${encodeURIComponent(itemId)}/production`, input);
}

export async function addDesignRevision(
  workId: string,
  input: { printingItemId?: string; fileIds: string[]; instructions?: string }
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/printing/designs`, input);
}

export async function decideDesignRevision(
  workId: string,
  designId: string,
  input: { approvalStatus: "CLIENT_APPROVED" | "CLIENT_REJECTED"; approvalDate?: string; approvalReference?: string; approvalRemarks?: string }
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/printing/designs/${encodeURIComponent(designId)}/decision`, input);
}

export async function addDisplayLocation(
  workId: string,
  input: Pick<DisplayLocation, "locationName" | "address" | "displayType"> & Partial<DisplayLocation>
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/display/locations`, input);
}

export async function updateDisplayLocation(
  workId: string,
  locationId: string,
  input: Partial<DisplayLocation>
): Promise<Work> {
  return http.patch<Work>(`/works/${encodeURIComponent(workId)}/display/locations/${encodeURIComponent(locationId)}`, input);
}

export async function transitionDisplayLocation(
  workId: string,
  locationId: string,
  status: DisplayLocation["status"],
  note = ""
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/display/locations/${encodeURIComponent(locationId)}/transition`, { status, note });
}

export async function addDisplayEvidence(
  workId: string,
  locationId: string,
  input: { fileIds: string[]; type: "BEFORE_INSTALLATION" | "INSTALLATION" | "COMPLETED_DISPLAY" | "SUPPORTING_DOCUMENT" }
): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/display/locations/${encodeURIComponent(locationId)}/evidence`, input);
}

export async function reviewDisplayEvidence(
  workId: string,
  locationId: string,
  evidenceId: string,
  input: { decision: "VERIFY" | "REJECT"; note?: string }
): Promise<Work> {
  return http.post<Work>(
    `/works/${encodeURIComponent(workId)}/display/locations/${encodeURIComponent(locationId)}/evidence/${encodeURIComponent(evidenceId)}/review`,
    input
  );
}

export async function addStageEvidence(workId: string, stageId: string, fileIds: string[]): Promise<Work> {
  return http.post<Work>(`/works/${encodeURIComponent(workId)}/execution/stages/${encodeURIComponent(stageId)}/evidence`, { fileIds });
}
