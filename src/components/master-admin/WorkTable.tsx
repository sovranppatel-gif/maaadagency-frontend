"use client";

import Link from "next/link";
import { Eye, UserPlus, CheckCircle2 } from "lucide-react";
import type { Work } from "@/lib/types";
import { Avatar } from "./ui/Avatar";
import { StatusBadge } from "./ui/StatusBadge";
import { PriorityBadge } from "./ui/PriorityBadge";
import { RowMenu } from "./ui/RowMenu";
import { useDirectory } from "@/lib/directory";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
        <div
          className={cn("h-full rounded-full", value === 100 ? "bg-success" : "bg-accent")}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="font-num text-xs font-semibold text-muted tabular-nums">{value}%</span>
    </div>
  );
}

export function WorkTable({
  works,
  onAssign,
  onComplete,
}: {
  works: Work[];
  onAssign?: (work: Work) => void;
  onComplete?: (work: Work) => void;
}) {
  const { employeeById } = useDirectory();
  return (
    <div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-2/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <th className="whitespace-nowrap px-3 py-3">Work ID</th>
              <th className="whitespace-nowrap px-3 py-3">Client / Requirement</th>
              <th className="whitespace-nowrap px-3 py-3">Employee</th>
              <th className="whitespace-nowrap px-3 py-3">Priority</th>
              <th className="whitespace-nowrap px-3 py-3">Deadline</th>
              <th className="whitespace-nowrap px-3 py-3">Progress</th>
              <th className="whitespace-nowrap px-3 py-3">Status</th>
              <th className="whitespace-nowrap px-3 py-3">Last Update</th>
              <th className="whitespace-nowrap px-3 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {works.map((work) => {
              const employee = employeeById(work.employeeId);
              return (
                <tr key={work.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-2/60">
                  <td className="whitespace-nowrap px-3 py-3 font-num text-xs text-muted">{work.id}</td>
                  <td className="px-3 py-3">
                    <p className="max-w-[220px] truncate font-bold text-fg">{work.title}</p><p className="text-[10px] text-muted">Delivery: {work.deliverySummary?.status?.replaceAll("_"," ") || "Not Recorded"}</p>
                    <p className="text-xs text-muted">{work.clientName}</p>
                  </td>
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
                    <PriorityBadge priority={work.priority} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDate(work.deadline)}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <ProgressBar value={work.progress} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <StatusBadge status={work.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">{timeAgo(work.updatedAt)}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/master-admin/work/${work.id}`}
                        aria-label="View work"
                        className="flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <RowMenu
                        actions={[
                          { label: employee ? "Reassign" : "Assign Employee", icon: UserPlus, onClick: () => onAssign?.(work) },
                          ...(work.status !== "COMPLETED"
                            ? [{ label: "Mark Completed", icon: CheckCircle2, onClick: () => onComplete?.(work) }]
                            : []),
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

      <div className="flex flex-col gap-3 md:hidden">
        {works.map((work) => {
          const employee = employeeById(work.employeeId);
          return (
            <div key={work.id} className="rounded-card border border-border bg-surface p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-fg">{work.title}</p><p className="text-[10px] text-muted">Delivery: {work.deliverySummary?.status?.replaceAll("_"," ") || "Not Recorded"}</p>
                  <p className="text-xs text-muted">{work.clientName}</p>
                </div>
                <StatusBadge status={work.status} />
              </div>
              <div className="mt-3">
                <ProgressBar value={work.progress} />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={work.priority} />
                  <span className="text-xs text-subtle">{formatDate(work.deadline)}</span>
                </div>
                <Link
                  href={`/master-admin/work/${work.id}`}
                  aria-label="View work"
                  className="flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-fg"
                >
                  <Eye className="h-4 w-4" />
                </Link>
              </div>
              {employee && <p className="mt-2 text-xs text-muted">Assigned to {employee.name}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
