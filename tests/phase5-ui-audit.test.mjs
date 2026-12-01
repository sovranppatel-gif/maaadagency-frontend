import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const frontendRoot = path.resolve(import.meta.dirname, "..");
const read = (relPath) => fs.readFileSync(path.join(frontendRoot, relPath), "utf8");

test("shared crm-tokens.css enforces Master Admin light palette and Employee dark palette", () => {
  const tokensCss = read("src/styles/crm-tokens.css");
  const adminTheme = read("src/app/master-admin/theme.css");
  const employeeTheme = read("src/app/employee/employee-theme.css");

  assert.match(adminTheme, /@import "\.\.\/\.\.\/styles\/crm-tokens\.css";/);
  assert.match(employeeTheme, /@import "\.\.\/\.\.\/styles\/crm-tokens\.css";/);

  // Light Mode must use Master Admin Bone Paper + #e0521f accent, NOT crimson red.
  const lightBlockMatch = tokensCss.match(/html\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/);
  assert.ok(lightBlockMatch, "Light theme block should exist");
  const lightBlock = lightBlockMatch[1];
  assert.match(lightBlock, /--bg:\s*#f4f2ec;/i);
  assert.match(lightBlock, /--surface:\s*#ffffff;/i);
  assert.match(lightBlock, /--border:\s*#dedad0;/i);
  assert.match(lightBlock, /--accent:\s*#e0521f;/i);
  assert.doesNotMatch(lightBlock, /#c5161d/i);

  // Dark Mode must use Employee Obsidian + Crimson #e1262d, NOT old Master Admin orange #ff6b3d.
  const darkBlockMatch = tokensCss.match(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
  assert.ok(darkBlockMatch, "Dark theme block should exist");
  const darkBlock = darkBlockMatch[1];
  assert.match(darkBlock, /--bg:\s*#0c0c0e;/i);
  assert.match(darkBlock, /--surface:\s*#141417;/i);
  assert.match(darkBlock, /--text:\s*#f5f5f5;/i);
  assert.match(darkBlock, /--accent:\s*#e1262d;/i);
  assert.doesNotMatch(tokensCss, /#ff6b3d/i);

  // Required shared --crm-* tokens and sharp Admin radii (4px control, 6px card).
  for (const token of [
    "--crm-bg",
    "--crm-surface",
    "--crm-surface-muted",
    "--crm-text",
    "--crm-text-muted",
    "--crm-border",
    "--crm-accent",
    "--crm-accent-hover",
    "--crm-radius-card",
    "--crm-radius-control",
    "--crm-shadow-card",
    "--crm-sidebar-bg",
    "--crm-table-header",
    "--crm-row-hover",
    "--crm-focus-ring",
  ]) {
    assert.match(tokensCss, new RegExp(`${token}:`), `Expected token ${token}`);
  }
  assert.match(tokensCss, /--crm-radius-card:\s*6px;/);
  assert.match(tokensCss, /--crm-radius-control:\s*4px;/);
});

test("themeInitScript applies persistent theme on both portals without flashing public pages", () => {
  const scriptSrc = read("src/lib/theme-script.ts");
  const match = scriptSrc.match(/export const themeInitScript = `([\s\S]*?)`;/);
  assert.ok(match, "themeInitScript template literal not found");
  const rawScript = match[1]
    .replace(/\$\{ADMIN_PREFIX\}/g, "/master-admin")
    .replace(/\$\{EMPLOYEE_PREFIX\}/g, "/employee")
    .replace(/\$\{THEME_STORAGE_KEY\}/g, "oxide-theme");

  function runInit(pathname, savedTheme = null) {
    const attrs = new Map();
    const storage = new Map(savedTheme ? [["oxide-theme", savedTheme]] : []);
    vm.runInNewContext(rawScript, {
      location: { pathname },
      localStorage: { getItem: (k) => storage.get(k) ?? null },
      document: { documentElement: { setAttribute: (k, v) => attrs.set(k, v) } },
    });
    return attrs.get("data-theme") ?? null;
  }

  assert.equal(runInit("/"), null, "Public landing page should not get data-theme");
  assert.equal(runInit("/master-admin"), "light", "Master Admin defaults to light");
  assert.equal(runInit("/employee/dashboard"), "light", "Employee Portal defaults to light");
  assert.equal(runInit("/master-admin/leads", "dark"), "dark", "Saved dark choice applies to Master Admin");
  assert.equal(runInit("/employee/tasks", "dark"), "dark", "Saved dark choice applies to Employee Portal");
  assert.equal(runInit("/employee/dashboard", "invalid"), "light", "Invalid theme value falls back to light");
});

test("theme provider switches immediately and persists choice cleanly", () => {
  const themeProvider = read("src/lib/theme.tsx");
  assert.match(themeProvider, /localStorage\.setItem\(STORAGE_KEY,\s*next\)/);
  assert.match(themeProvider, /root\.setAttribute\("data-theme",\s*next\)/);
  assert.match(themeProvider, /pathname\.startsWith\("\/employee"\)/);
});

test("role-specific navigation enforces RBAC boundaries in Admin and keeps Admin nav out of Employee", () => {
  const adminNav = read("src/lib/admin-nav.ts");
  const employeeShell = read("src/components/employee/EmployeePortalShell.tsx");

  assert.match(adminNav, /label:\s*"Settings"[\s\S]*?roles:\s*\["MASTER_ADMIN"\]/);
  assert.match(adminNav, /label:\s*"Employees"[\s\S]*?roles:\s*\["MASTER_ADMIN",\s*"ADMIN"\]/);
  assert.match(adminNav, /label:\s*"Excel Import \/ Export"[\s\S]*?roles:\s*\["MASTER_ADMIN",\s*"ADMIN"\]/);

  // Employee shell must never expose /master-admin navigation links
  assert.doesNotMatch(employeeShell, /href[=:]\s*["'`]\/master-admin/);
  for (const href of [
    "/employee/dashboard",
    "/employee/leads",
    "/employee/tasks",
    "/employee/follow-ups",
    "/employee/visits",
    "/employee/quotations",
    "/employee/notifications",
    "/employee/profile",
  ]) {
    assert.ok(employeeShell.includes(href), `Employee shell missing nav route ${href}`);
  }
});

test("Employee Dashboard reuses Master Admin Card, StatCard, StatusBadge, and EmptyState components", () => {
  const empDash = read("src/app/employee/(protected)/dashboard/page.tsx");
  assert.match(empDash, /from "@\/components\/master-admin\/StatCard"/);
  assert.match(empDash, /from "@\/components\/master-admin\/ui\/Card"/);
  assert.match(empDash, /from "@\/components\/master-admin\/ui\/EmptyState"/);
  assert.match(empDash, /from "@\/components\/master-admin\/ui\/StatusBadge"/);

  for (const kpiHref of ["/employee/leads", "/employee/tasks", "/employee/follow-ups", "/employee/visits"]) {
    assert.ok(empDash.includes(kpiHref), `Employee dashboard missing KPI/action link ${kpiHref}`);
  }
  assert.match(empDash, /overflow-x-auto/);
  assert.match(empDash, /md:hidden/);
});

test("Master Admin Dashboard preserves KPI links, workflow pipeline, and WhatsApp card without static orange leaks", () => {
  const adminDash = read("src/app/master-admin/(dashboard)/page.tsx");
  for (const href of [
    "/master-admin/leads",
    "/master-admin/work",
    "/master-admin/visits",
    "/master-admin/quotations/new",
    "/master-admin/leads/import-export",
    "/master-admin/employees",
    "/master-admin/whatsapp",
    "/master-admin/follow-ups",
  ]) {
    assert.ok(adminDash.includes(href), `Master Admin dashboard missing link ${href}`);
  }
  assert.doesNotMatch(adminDash, /#ff6b3d/i);
});

test("Shared Modal, ConfirmDialog, and Tables use unified surface/border/radius classes and responsive wrappers", () => {
  const modal = read("src/components/master-admin/ui/Modal.tsx");
  const confirm = read("src/components/master-admin/ui/ConfirmDialog.tsx");
  const leadTable = read("src/components/master-admin/LeadTable.tsx");
  const workTable = read("src/components/master-admin/WorkTable.tsx");

  assert.match(modal, /rounded-card border border-border bg-surface/);
  assert.match(confirm, /rounded-control border border-border bg-surface/);
  assert.match(confirm, /bg-danger|bg-accent/);
  assert.match(leadTable, /overflow-x-auto/);
  assert.match(leadTable, /md:hidden/);
  assert.match(workTable, /overflow-x-auto/);
  assert.match(workTable, /md:hidden/);
});
