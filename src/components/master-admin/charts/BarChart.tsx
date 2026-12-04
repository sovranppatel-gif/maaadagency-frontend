"use client";

import { motion, useReducedMotion } from "motion/react";

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

export function BarChart({
  data,
  height = 180,
  color = "var(--accent)",
  valueFormatter = (value) => String(value),
}: {
  data: BarDatum[];
  height?: number;
  color?: string;
  valueFormatter?: (value: number) => string;
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="flex items-end gap-3" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex w-full flex-1 items-end">
            <motion.div
              initial={reduceMotion ? false : { height: 0 }}
              animate={{ height: `${(d.value / max) * 100}%` }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.5, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="w-full rounded-t-control"
              style={{ backgroundColor: d.color || color, minHeight: d.value > 0 ? 4 : 0 }}
              title={`${d.label}: ${valueFormatter(d.value)}`}
            />
          </div>
          <span className="text-center text-[10px] font-semibold leading-tight text-muted">{d.label}</span>
          <span className="font-num text-xs font-bold text-fg tabular-nums">{valueFormatter(d.value)}</span>
        </div>
      ))}
    </div>
  );
}
