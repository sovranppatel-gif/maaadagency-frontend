import {
  LayoutDashboard,
  Inbox,
  ClipboardList,
  CalendarClock,
  MapPin,
  MessageCircle,
  Users,
  Building2,
  FolderKanban,
  Layers,
  FileText,
  Bell,
  BarChart3,
  Settings,
  FileSpreadsheet,
  IndianRupee,
  Mail,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "./types";

export type AdminNavGroup = "Overview" | "Pipeline" | "Directory" | "Workspace";

export interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  group: AdminNavGroup;
  /** Omitted = visible to every signed-in role. */
  roles?: Role[];
  /** Extra search terms for the command palette. */
  keywords?: string;
}

export const adminNavGroups: AdminNavGroup[] = ["Overview", "Pipeline", "Directory", "Workspace"];

export const adminNavItems: AdminNavItem[] = [
  { label: "Dashboard", href: "/master-admin", icon: LayoutDashboard, group: "Overview", keywords: "home overview kpi" },
  { label: "Analytics", href: "/master-admin/analytics", icon: BarChart3, group: "Overview", roles: ["MASTER_ADMIN", "ADMIN"], keywords: "reports charts stats" },
  { label: "Leads", href: "/master-admin/leads", icon: Inbox, group: "Pipeline", keywords: "enquiries requirements" },
  {
    label: "Excel Import / Export",
    href: "/master-admin/leads/import-export",
    icon: FileSpreadsheet,
    group: "Pipeline",
    roles: ["MASTER_ADMIN", "ADMIN"],
    keywords: "excel xlsx csv import export migration bulk",
  },
  { label: "WhatsApp Inbox", href: "/master-admin/whatsapp", icon: MessageCircle, group: "Pipeline", keywords: "chat messages bot faq" },
  { label: "Client Feedback", href: "/master-admin/feedback", icon: MessageSquare, group: "Pipeline", roles:["MASTER_ADMIN"], keywords:"post delivery feedback satisfaction complaints resolution" },
  { label: "Delivery Management", href: "/master-admin/deliveries", icon: ClipboardList, group: "Pipeline", roles:["MASTER_ADMIN"], keywords:"client delivery handover proof schedule" },
  { label: "Work Management", href: "/master-admin/work", icon: ClipboardList, group: "Pipeline", keywords: "tasks assignments" },
  { label: "Follow-ups", href: "/master-admin/follow-ups", icon: CalendarClock, group: "Pipeline", keywords: "sales reminders contact reports" },
  { label: "Customer Visits", href: "/master-admin/visits", icon: MapPin, group: "Pipeline", keywords: "site meetings schedule calendar visits" },
  { label: "Quotations", href: "/master-admin/quotations", icon: FileText, group: "Pipeline", keywords: "quotes pricing approval pdf" },
  { label: "Payments", href: "/master-admin/payments", icon: IndianRupee, group: "Pipeline", roles: ["MASTER_ADMIN"], keywords: "invoices billing advances due" },
  { label: "Invoices", href: "/master-admin/invoices", icon: FileText, group: "Pipeline", roles: ["MASTER_ADMIN"], keywords: "final bills tax billing credit notes" },
  { label: "Receipts", href: "/master-admin/receipts", icon: IndianRupee, group: "Pipeline", roles: ["MASTER_ADMIN"], keywords: "payment receipt reversal" },
  { label: "Clients", href: "/master-admin/clients", icon: Building2, group: "Directory", keywords: "customers companies" },
  { label: "Client Finances", href: "/master-admin/client-finances", icon: IndianRupee, group: "Directory", roles: ["MASTER_ADMIN"], keywords: "balances dues statements account" },
  { label: "Projects", href: "/master-admin/projects", icon: FolderKanban, group: "Directory" },
  { label: "Employees", href: "/master-admin/employees", icon: Users, group: "Directory", roles: ["MASTER_ADMIN", "ADMIN"], keywords: "team staff" },
  { label: "Services", href: "/master-admin/services", icon: Layers, group: "Directory" },
  { label: "Team Chat", href: "/master-admin/chat", icon: MessageSquare, group: "Workspace", keywords: "firestore messages internal rooms" },
  { label: "Communications", href: "/master-admin/communications", icon: Mail, group: "Workspace", roles: ["MASTER_ADMIN"], keywords: "email automation templates smtp resend fcm" },
  { label: "Files & Reports", href: "/master-admin/files", icon: FileText, group: "Workspace", keywords: "uploads documents" },
  { label: "Reports Center", href: "/master-admin/reports", icon: FileSpreadsheet, group: "Workspace", roles: ["MASTER_ADMIN"], keywords: "exports financial sales performance" },
  { label: "Notifications", href: "/master-admin/notifications", icon: Bell, group: "Workspace", keywords: "alerts" },
  { label: "Settings", href: "/master-admin/settings", icon: Settings, group: "Workspace", roles: ["MASTER_ADMIN"], keywords: "config whatsapp ai" },
];

/** Main sections pinned to the mobile bottom tab bar (plus a "Menu" tab). */
export const mobileTabHrefs = ["/master-admin", "/master-admin/leads", "/master-admin/whatsapp", "/master-admin/work"];

export function navItemsForRole(role?: Role): AdminNavItem[] {
  return adminNavItems.filter((item) => !item.roles || !role || item.roles.includes(role));
}

export function isNavActive(item: AdminNavItem, pathname: string): boolean {
  if (item.href === "/master-admin") return pathname === item.href;
  if (item.href === "/master-admin/leads") {
    return (
      pathname === "/master-admin/leads" ||
      (pathname.startsWith("/master-admin/leads/") && !pathname.startsWith("/master-admin/leads/import-export"))
    );
  }
  return pathname.startsWith(item.href);
}

export function getPageTitle(pathname: string): string {
  if (pathname === "/master-admin") return "Dashboard";
  if (pathname === "/master-admin/leads/import-export") return "Excel Import / Export";
  if (pathname.startsWith("/master-admin/invoices/")) return "Invoice Details";
  if (pathname.startsWith("/master-admin/client-finances/")) return "Client Account";
  if (pathname.includes("/leads/")) return "Lead Details";
  if (pathname.includes("/work/")) return "Work Details";
  if (pathname.includes("/employees/")) return "Employee Profile";
  if (pathname.includes("/clients/")) return "Client Profile";
  if (pathname.includes("/projects/")) return "Project Details";
  const match = adminNavItems.find((i) => i.href !== "/master-admin" && pathname.startsWith(i.href));
  if (match) return match.label;
  return "Master Admin";
}

export interface Breadcrumb {
  label: string;
  href?: string;
}

/** Admin › Section › Detail. The last crumb has no href (current page). */
export function getBreadcrumbs(pathname: string): Breadcrumb[] {
  const crumbs: Breadcrumb[] = [{ label: "Admin", href: "/master-admin" }];
  if (pathname === "/master-admin") return [...crumbs, { label: "Dashboard" }];

  const section = adminNavItems.find((i) => i.href !== "/master-admin" && pathname.startsWith(i.href));
  if (!section) return [...crumbs, { label: getPageTitle(pathname) }];

  if (pathname === section.href) return [...crumbs, { label: section.label }];
  return [...crumbs, { label: section.label, href: section.href }, { label: getPageTitle(pathname) }];
}
