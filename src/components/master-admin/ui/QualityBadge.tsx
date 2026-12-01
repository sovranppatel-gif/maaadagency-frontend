import { cn } from "@/lib/utils";
import type { LeadQuality } from "@/lib/types";

export const LEAD_QUALITIES: LeadQuality[] = ["HOT", "WARM", "COLD", "TRY", "WASTE"];

const styles: Record<LeadQuality | "UNCLASSIFIED", string> = {
  HOT: "bg-danger-soft text-danger ring-danger/25",
  WARM: "bg-warning-soft text-warning ring-warning/25",
  COLD: "bg-info-soft text-info ring-info/25",
  TRY: "bg-violet-50 text-violet-700 ring-violet-600/20",
  WASTE: "bg-surface-2 text-muted ring-border",
  UNCLASSIFIED: "bg-surface-2/60 text-subtle ring-border",
};

const dots: Record<LeadQuality | "UNCLASSIFIED", string> = {
  HOT: "bg-danger",
  WARM: "bg-warning",
  COLD: "bg-info",
  TRY: "bg-violet-500",
  WASTE: "bg-subtle",
  UNCLASSIFIED: "bg-border-strong",
};

export function QualityBadge({ quality, className }: { quality?: LeadQuality | null; className?: string }) {
  const key = quality ?? "UNCLASSIFIED";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset",
        styles[key],
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dots[key])} />
      {quality ?? "Unclassified"}
    </span>
  );
}
