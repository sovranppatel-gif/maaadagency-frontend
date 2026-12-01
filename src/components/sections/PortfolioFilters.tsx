"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function PortfolioFilters<T extends string>({
  filters,
  active,
  counts,
  onChange,
}: {
  filters: readonly T[];
  active: T;
  counts: Record<string, number>;
  onChange: (filter: T) => void;
}) {
  const reduced = useReducedMotion();

  return (
    // Scrolls sideways on small screens instead of wrapping into a tall block.
    <div className="no-scrollbar -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <div role="group" aria-label="Filter projects by category" className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
        {filters.map((filter) => {
          const isActive = filter === active;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(filter)}
              className={cn(
                "relative inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors",
                isActive
                  ? "border-transparent text-white"
                  : "border-black/10 bg-white text-brand-dark/75 hover:border-brand-dark/35 hover:text-brand-dark"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="active-portfolio-tab"
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-full bg-brand-dark shadow-sm"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{filter}</span>
              <span
                className={cn(
                  "relative z-10 rounded-full px-1.5 text-[11px] font-bold transition-colors",
                  isActive ? "bg-brand-red text-white" : "bg-brand-gray text-black/50"
                )}
              >
                {counts[filter]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
