"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatCardTone = "red" | "accent" | "neutral" | "info" | "warning" | "success";

const iconTones: Record<StatCardTone, string> = {
  red: "bg-accent text-accent-fg",
  accent: "bg-accent-soft text-accent",
  neutral: "bg-surface-2 text-muted",
  info: "bg-info-soft text-info",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
};

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  change,
  tone = "neutral",
  href,
  index = 0,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  change?: { value: string; positive: boolean };
  tone?: StatCardTone;
  href?: string;
  index?: number;
}) {
  const reduceMotion = useReducedMotion();

  const content = (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.28, delay: index * 0.03, ease: [0.16, 1, 0.3, 1] }}
      whileHover={href && !reduceMotion ? { y: -2 } : undefined}
      className={cn(
        "group relative flex h-full flex-col justify-between overflow-hidden rounded-card border border-border bg-surface p-4 transition-colors duration-150 sm:p-5",
        href && "cursor-pointer hover:border-border-strong hover:bg-surface-2/30"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-control", iconTones[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        {change && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold",
              change.positive ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
            )}
          >
            {change.positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {change.value}
          </span>
        )}
      </div>

      <div className="mt-4">
        <p className="font-num text-2xl font-extrabold tracking-tight text-fg tabular-nums sm:text-3xl">{value}</p>
        <p className="mt-1 text-xs font-medium text-muted">{label}</p>
        {hint && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-subtle">
            <span className="truncate">{hint}</span>
            {href && <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-fg" aria-hidden />}
          </div>
        )}
      </div>
    </motion.div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full rounded-card">
        {content}
      </Link>
    );
  }
  return content;
}
