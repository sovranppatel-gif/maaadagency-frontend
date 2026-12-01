import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/types";

const styles: Record<Priority, string> = {
  LOW: "bg-surface-2 text-muted",
  MEDIUM: "bg-info-soft text-info",
  HIGH: "bg-warning-soft text-warning",
  URGENT: "bg-danger-soft text-danger",
};

const dots: Record<Priority, string> = {
  LOW: "bg-subtle",
  MEDIUM: "bg-info",
  HIGH: "bg-warning",
  URGENT: "bg-danger",
};

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
        styles[priority],
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dots[priority], priority === "URGENT" && "animate-pulse")} />
      {priority}
    </span>
  );
}
