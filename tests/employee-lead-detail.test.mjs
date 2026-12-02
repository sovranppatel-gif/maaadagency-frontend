import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const frontendRoot = path.resolve(import.meta.dirname, "..");
const read = (relPath) => fs.readFileSync(path.join(frontendRoot, relPath), "utf8");

test("Employee Lead Detail page organizes workflow sections in required order with Next Best Action", () => {
  const pageSrc = read("src/app/employee/(protected)/leads/[id]/page.tsx");

  const order = [
    "Back to My Leads",
    "Edit Details",
    "Next Best Action",
    "1. Customer Overview",
    "Lead Workflow Status",
    "Assignment &amp; Record Details",
    ">Lead Quality<",
    "<EmployeeLeadFollowUpPanel",
    "<LeadVisitsPanel",
    "<LeadQuotationPanel",
    "<LinkedWorkOrdersPanel",
    "<EmployeeLeadEditModal",
  ];

  let prev = -1;
  for (const marker of order) {
    const idx = pageSrc.indexOf(marker);
    assert.ok(idx > prev, `Expected "${marker}" to appear in order`);
    prev = idx;
  }

  // Employee Lead Status transitions limited cleanly
  assert.match(pageSrc, /handleStatusTransition\("In Progress"\)/);
  assert.match(pageSrc, /handleStatusTransition\("Submitted"\)/);
  assert.match(pageSrc, /lead\.status === "Approved" \|\| lead\.status === "Completed"/);

  // Gracefully handles reassignment revocation
  assert.match(pageSrc, /reason\.status === 403 \|\| reason\.status === 404/);
});

test("EmployeeLeadEditModal restricts editable fields to backend employeeUpdate schema", () => {
  const modalSrc = read("src/components/leads/EmployeeLeadEditModal.tsx");

  assert.match(modalSrc, /updateLead\(lead\.id, payload\)/);
  assert.match(modalSrc, /Modal/);

  for (const forbidden of ["assignedEmployeeId", "creationSource", "internalRemarks", "next.budget =", "next.status ="]) {
    assert.ok(!modalSrc.includes(forbidden), `EmployeeLeadEditModal must not submit ${forbidden}`);
  }
});

test("LinkedWorkOrdersPanel enables task click-through only when Employee is Execution Assignee", () => {
  const workPanelSrc = read("src/components/leads/LinkedWorkOrdersPanel.tsx");
  assert.match(workPanelSrc, /String\(work\.employeeId\) === String\(user\.employeeId\)/);
  assert.match(workPanelSrc, /canOpenTask \?/);
  assert.match(workPanelSrc, /View-only/);
  assert.match(workPanelSrc, /\/employee\/tasks\/\$\{work\.code \?\? work\.id\}/);
});

test("Follow-up summary, visits highlighting, and Phase 5 unified CRM tokens are enforced consistently", () => {
  const tokenFiles = [
    "src/app/employee/(protected)/leads/[id]/page.tsx",
    "src/components/leads/EmployeeLeadEditModal.tsx",
    "src/components/employee/EmployeeLeadFollowUpPanel.tsx",
    "src/components/leads/HistoricalFollowUpsList.tsx",
    "src/components/visits/LeadVisitsPanel.tsx",
    "src/components/visits/VisitStatusBadge.tsx",
    "src/components/quotations/LeadQuotationPanel.tsx",
    "src/components/leads/LinkedWorkOrdersPanel.tsx",
  ];

  for (const file of tokenFiles) {
    const src = read(file);
    assert.doesNotMatch(src, /\bbg-white\b/, `${file} must not hardcode bg-white`);
    assert.doesNotMatch(src, /\bbg-neutral-50\b/, `${file} must not hardcode bg-neutral-50`);
    assert.doesNotMatch(src, /\brounded-2xl\b/, `${file} must use rounded-card instead of rounded-2xl`);
    assert.doesNotMatch(src, /\bborder-black\//, `${file} must use border-border instead of border-black/*`);
    assert.doesNotMatch(src, /\btext-neutral-900\b/, `${file} must use text-fg instead of text-neutral-900`);
  }

  const followUpSrc = read("src/components/employee/EmployeeLeadFollowUpPanel.tsx");
  assert.match(followUpSrc, /Attempts Used \/ Allowed/);
  assert.match(followUpSrc, /Last Call Response/);
  assert.match(followUpSrc, /Next Scheduled Follow-up/);
  assert.match(followUpSrc, /Overdue/);
  assert.match(followUpSrc, /formatDateTime/);

  const visitsSrc = read("src/components/visits/LeadVisitsPanel.tsx");
  assert.match(visitsSrc, /Upcoming/);
  assert.match(visitsSrc, /Schedule Visit/);
});
