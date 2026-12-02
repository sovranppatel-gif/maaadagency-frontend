import { cn } from "@/lib/utils";
import type { VisitStatus } from "@/lib/types";
import { visitStatusLabel } from "@/lib/api/visits";

const styles: Record<VisitStatus, string> = {
  SCHEDULED: "bg-info-soft text-info ring-info/25",
  RESCHEDULED: "bg-warning-soft text-warning ring-warning/25",
  COMPLETED: "bg-success-soft text-success ring-success/25",
  CANCELLED: "bg-surface-2 text-muted ring-border",
};

const dots: Record<VisitStatus, string> = {
  SCHEDULED: "bg-info",
  RESCHEDULED: "bg-warning",
  COMPLETED: "bg-success",
  CANCELLED: "bg-muted",
};

export function VisitStatusBadge({ status, className }: { status: VisitStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset",
        styles[status] ?? "bg-surface-2 text-muted ring-border",
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dots[status] ?? "bg-muted")} aria-hidden />
      {visitStatusLabel(status)}
    </span>
  );
}
