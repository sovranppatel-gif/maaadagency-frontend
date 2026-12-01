import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const frontendRoot = path.resolve(import.meta.dirname, "..");
const read = (relPath) => fs.readFileSync(path.join(frontendRoot, relPath), "utf8");

test("EmployeePortalShell groups navigation into Overview, Lead Management, Work Management, and Workspace", () => {
  const shellSrc = read("src/components/employee/EmployeePortalShell.tsx");

  for (const group of ["Overview", "Lead Management", "Work Management", "Workspace"]) {
    assert.match(shellSrc, new RegExp(`"${group}"`), `Missing group: ${group}`);
  }

  for (const [label, href] of [
    ["Dashboard", "/employee/dashboard"],
    ["My Leads", "/employee/leads"],
    ["Add New Lead", "/employee/leads/new"],
    ["My Follow-ups", "/employee/follow-ups"],
    ["Customer Visits", "/employee/visits"],
    ["My Quotations", "/employee/quotations"],
    ["My Tasks / Work Orders", "/employee/tasks"],
    ["Notifications", "/employee/notifications"],
    ["My Profile", "/employee/profile"],
  ]) {
    assert.match(shellSrc, new RegExp(`label:\\s*"${label.replace("/", "\\/")}"`), `Missing label: ${label}`);
    assert.match(shellSrc, new RegExp(`href:\\s*"${href}"`), `Missing href: ${href}`);
  }

  // Exact match so /employee/leads/new does not double-highlight My Leads.
  assert.match(shellSrc, /pathname !== "\/employee\/leads\/new"/);
});

test("Employee manual lead creation page supports EMPLOYEE_MANUAL, Idempotency-Key, and unified CRM styling", () => {
  const newLeadSrc = read("src/app/employee/(protected)/leads/new/page.tsx");
  const employeeLeadsSrc = read("src/app/employee/(protected)/leads/page.tsx");

  assert.match(newLeadSrc, /"EMPLOYEE_MANUAL"/);
  assert.match(newLeadSrc, /createLeadWithMeta/);
  assert.match(newLeadSrc, /crypto\.randomUUID\(\)/);
  assert.match(newLeadSrc, /rounded-control/);
  assert.match(newLeadSrc, /bg-accent/);

  assert.match(employeeLeadsSrc, /href="\/employee\/leads\/new"/);
  assert.match(employeeLeadsSrc, /Add New Lead/);
  assert.match(employeeLeadsSrc, /Created by Me/);
});

test("QuotationDetail and ConvertToWorkModal separate internal approval, Admin customer acceptance, and Work conversion", () => {
  const detailSrc = read("src/components/quotations/QuotationDetail.tsx");
  const modalSrc = read("src/components/quotations/ConvertToWorkModal.tsx");
  const panelSrc = read("src/components/leads/LinkedWorkOrdersPanel.tsx");

  assert.match(detailSrc, /Record Customer Acceptance Decision/);
  assert.match(detailSrc, /CHANGES_REQUESTED/);
  assert.match(detailSrc, /Convert to Work Order/);
  assert.match(detailSrc, /ConvertToWorkModal/);
  assert.match(detailSrc, /Master Admin records formal customer acceptance or rejection/);

  assert.match(modalSrc, /convertQuotationToWork/);
  assert.match(modalSrc, /without overwriting Lead Sales ownership/);
  assert.match(modalSrc, /crypto\.randomUUID\(\)/);

  assert.match(panelSrc, /Linked Work Orders/);
  assert.match(panelSrc, /independent.*Lead Sales ownership|independently of Lead Sales ownership/i);
});

test("Lead detail views and dashboards expose Phase 6 attribution and pipeline visibility", () => {
  const adminLeadDetail = read("src/app/master-admin/(dashboard)/leads/[id]/page.tsx");
  const employeeLeadDetail = read("src/app/employee/(protected)/leads/[id]/page.tsx");
  const adminDashboard = read("src/app/master-admin/(dashboard)/page.tsx");
  const employeeDashboard = read("src/app/employee/(protected)/dashboard/page.tsx");

  assert.match(adminLeadDetail, /LinkedWorkOrdersPanel/);
  assert.match(adminLeadDetail, /reassignmentHistory/);
  assert.match(employeeLeadDetail, /LinkedWorkOrdersPanel/);
  assert.match(employeeLeadDetail, /createdByName/);

  assert.match(adminDashboard, /employeeCreatedLeads|Lead-to-Work/i);
  assert.match(employeeDashboard, /getEmployeeDashboardSummary/);
  assert.match(employeeDashboard, /leadsCreatedByMe/);
});
