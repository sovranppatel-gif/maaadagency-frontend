"use client";

import { motion, useReducedMotion } from "motion/react";

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  values?: number[];
}

export interface BarSeries {
  label: string;
  color: string;
}

export function BarChart({
  data,
  height = 180,
  color = "var(--accent)",
  valueFormatter = (value) => String(value),
  series,
}: {
  data: BarDatum[];
  height?: number;
  color?: string;
  valueFormatter?: (value: number) => string;
  series?: BarSeries[];
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(...data.flatMap((datum) => datum.values || [datum.value]).map((value) => Math.abs(value)), 1);

  return (
    <div className="flex items-end gap-3" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex w-full flex-1 items-end">
            <div className="flex h-full w-full items-end justify-center gap-1">
              {(series && d.values ? d.values : [d.value]).map((value, seriesIndex) => (
                <motion.div
                  key={series?.[seriesIndex]?.label ?? d.label}
                  initial={reduceMotion ? false : { height: 0 }}
                  animate={{ height: `${(Math.abs(value) / max) * 100}%` }}
                  transition={reduceMotion ? { duration: 0 } : { duration: 0.5, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  className={`${series && d.values ? "flex-1" : "w-full"} rounded-t-control`}
                  style={{
                    backgroundColor: value < 0 ? "var(--danger)" : series?.[seriesIndex]?.color || d.color || color,
                    minHeight: value > 0 ? 4 : 0,
                  }}
                  title={`${d.label}${series?.[seriesIndex] ? ` · ${series[seriesIndex].label}` : ""}: ${valueFormatter(value)}`}
                />
              ))}
            </div>
          </div>
          <span className="text-center text-[10px] font-semibold leading-tight text-muted">{d.label}</span>
          <span className="font-num text-xs font-bold text-fg tabular-nums">
            {series && d.values
              ? d.values.map(valueFormatter).join(" / ")
              : valueFormatter(d.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
