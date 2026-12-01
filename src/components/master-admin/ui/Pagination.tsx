"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  totalPages,
  onChange,
  totalItems,
  pageSize,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
}) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1
  );

  const start = totalItems && pageSize ? (page - 1) * pageSize + 1 : undefined;
  const end = totalItems && pageSize ? Math.min(page * pageSize, totalItems) : undefined;

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-1 pt-4 sm:flex-row">
      {totalItems !== undefined ? (
        <p className="text-xs text-muted">
          Showing <span className="font-semibold text-fg tabular-nums">{start}</span>–
          <span className="font-semibold text-fg tabular-nums">{end}</span> of{" "}
          <span className="font-semibold text-fg tabular-nums">{totalItems}</span>
        </p>
      ) : (
        <p className="text-xs text-muted tabular-nums">
          Page <span className="font-semibold text-fg">{page}</span> of{" "}
          <span className="font-semibold text-fg">{totalPages}</span>
        </p>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page === 1}
          onClick={() => onChange(page - 1)}
          className="flex h-8 w-8 items-center justify-center rounded-control border border-border bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pages.map((p, i) => (
          <span key={p} className="flex items-center">
            {i > 0 && pages[i - 1] !== p - 1 && <span className="px-1 text-xs text-subtle">…</span>}
            <button
              type="button"
              onClick={() => onChange(p)}
              className={cn(
                "flex h-8 min-w-8 items-center justify-center rounded-control px-2 font-num text-xs font-bold tabular-nums transition-colors",
                p === page ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              {p}
            </button>
          </span>
        ))}
        <button
          type="button"
          disabled={page === totalPages}
          onClick={() => onChange(page + 1)}
          className="flex h-8 w-8 items-center justify-center rounded-control border border-border bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
