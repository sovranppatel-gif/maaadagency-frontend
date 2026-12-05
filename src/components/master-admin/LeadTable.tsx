"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, UserPlus, MessageCircle, Trash2 } from "lucide-react";
import type { Lead } from "@/lib/types";
import { Avatar } from "./ui/Avatar";
import { StatusBadge } from "./ui/StatusBadge";
import { PriorityBadge } from "./ui/PriorityBadge";
import { QualityBadge } from "./ui/QualityBadge";
import { RowMenu } from "./ui/RowMenu";
import { useDirectory } from "@/lib/directory";
import { timeAgo } from "@/lib/format";

export function LeadTable({
  leads,
  compact = false,
  dashboardCompact = false,
  onAssign,
  onDelete,
}: {
  leads: Lead[];
  compact?: boolean;
  dashboardCompact?: boolean;
  onAssign?: (lead: Lead) => void;
  onDelete?: (lead: Lead) => void;
}) {
  const router = useRouter();
  const { employeeById } = useDirectory();
  return (
    <div>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className={`w-full ${dashboardCompact ? "min-w-[700px]" : "min-w-[860px]"} border-collapse text-sm`}>
          <thead>
            {dashboardCompact ? (
              <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="whitespace-nowrap px-3 py-3">Client</th>
                <th className="whitespace-nowrap px-3 py-3">Service</th>
                <th className="whitespace-nowrap px-3 py-3">Assigned Employee</th>
                <th className="whitespace-nowrap px-3 py-3">Lead Quality</th>
                <th className="whitespace-nowrap px-3 py-3">Status</th>
                <th className="whitespace-nowrap px-3 py-3">Latest Activity</th>
              </tr>
            ) : (
              <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
              {!compact && <th className="whitespace-nowrap px-3 py-3">Lead ID</th>}
              <th className="whitespace-nowrap px-3 py-3">Client</th>
              <th className="whitespace-nowrap px-3 py-3">Phone</th>
              <th className="whitespace-nowrap px-3 py-3">Service</th>
              <th className="whitespace-nowrap px-3 py-3">Requirement</th>
              {!compact && <th className="whitespace-nowrap px-3 py-3">Source</th>}
              <th className="whitespace-nowrap px-3 py-3">Assigned To</th>
              <th className="whitespace-nowrap px-3 py-3">Quality</th>
              <th className="whitespace-nowrap px-3 py-3">Priority</th>
              <th className="whitespace-nowrap px-3 py-3">Status</th>
              <th className="whitespace-nowrap px-3 py-3">Received</th>
              <th className="whitespace-nowrap px-3 py-3 text-right">Action</th>
              </tr>
            )}
          </thead>
          <tbody>
            {leads.map((lead) => {
              const employee = employeeById(lead.assignedEmployeeId);
              if (dashboardCompact) {
                return (
                  <tr key={lead.id} className="group border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                    <td className="whitespace-nowrap px-3 py-3">
                      <Link href={`/master-admin/leads/${lead.id}`} className="font-bold text-fg hover:text-accent">{lead.clientName}</Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{lead.service}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{employee?.name ?? "Unassigned"}</td>
                    <td className="whitespace-nowrap px-3 py-3"><QualityBadge quality={lead.quality} /></td>
                    <td className="whitespace-nowrap px-3 py-3"><StatusBadge status={lead.status} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{timeAgo(lead.updatedAt || lead.createdAt)}</td>
                  </tr>
                );
              }
              return (
                <tr key={lead.id} className="group border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                  {!compact && (
                    <td className="whitespace-nowrap px-3 py-3 font-num text-xs text-muted">{lead.id}</td>
                  )}
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={lead.clientName} size="sm" />
                      <div>
                        <p className="font-bold text-fg">{lead.clientName}</p>
                        {lead.company && lead.company !== lead.clientName && (
                          <p className="text-xs text-muted">{lead.company}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted">{lead.phone}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted">{lead.service}</td>
                  <td className="max-w-[180px] truncate px-3 py-3 text-muted">{lead.requirement}</td>
                  {!compact && <td className="whitespace-nowrap px-3 py-3 text-muted">{lead.source}</td>}
                  <td className="whitespace-nowrap px-3 py-3">
                    {employee ? (
                      <div className="flex items-center gap-2">
                        <Avatar name={employee.name} size="xs" color={employee.avatarColor} />
                        <span className="text-fg">{employee.name.split(" ")[0]}</span>
                      </div>
                    ) : (
                      <span className="text-subtle">Unassigned</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <QualityBadge quality={lead.quality} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <PriorityBadge priority={lead.priority} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <StatusBadge status={lead.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{timeAgo(lead.createdAt)}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/master-admin/leads/${lead.id}`}
                        aria-label="View lead"
                        className="flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <RowMenu
                        actions={[
                          ...(onAssign ? [{ label: "Assign Employee", icon: UserPlus, onClick: () => onAssign(lead) }] : []),
                          { label: "Open WhatsApp", icon: MessageCircle, onClick: () => router.push("/master-admin/whatsapp") },
                          ...(onDelete ? [{ label: "Delete Lead", icon: Trash2, destructive: true, onClick: () => onDelete(lead) }] : []),
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-3 md:hidden">
        {leads.map((lead) => {
          const employee = employeeById(lead.assignedEmployeeId);
          if (dashboardCompact) {
            return (
              <Link key={lead.id} href={`/master-admin/leads/${lead.id}`} className="rounded-card border border-border bg-surface p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-fg">{lead.clientName}</p>
                    <p className="mt-1 text-xs text-muted">{lead.service} · {employee?.name ?? "Unassigned"}</p>
                  </div>
                  <StatusBadge status={lead.status} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <QualityBadge quality={lead.quality} />
                  <span className="text-xs text-subtle">{timeAgo(lead.updatedAt || lead.createdAt)}</span>
                </div>
              </Link>
            );
          }
          return (
            <div key={lead.id} className="rounded-card border border-border bg-surface p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Avatar name={lead.clientName} size="sm" />
                  <div>
                    <p className="text-sm font-bold text-fg">{lead.clientName}</p>
                    <p className="text-xs text-muted">{lead.phone}</p>
                  </div>
                </div>
                <StatusBadge status={lead.status} />
              </div>
              <p className="mt-2.5 text-sm text-muted">
                <span className="font-semibold text-fg">{lead.service}</span> · {lead.requirement}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <QualityBadge quality={lead.quality} />
                  <PriorityBadge priority={lead.priority} />
                  <span className="text-xs text-subtle">{timeAgo(lead.createdAt)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    href={`/master-admin/leads/${lead.id}`}
                    aria-label="View lead"
                    className="flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-fg"
                  >
                    <Eye className="h-4 w-4" />
                  </Link>
                  {onAssign && (
                    <button
                      type="button"
                      onClick={() => onAssign(lead)}
                      aria-label="Assign employee"
                      className="flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-fg"
                    >
                      <UserPlus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              {employee && <p className="mt-2 text-xs text-muted">Assigned to {employee.name}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
