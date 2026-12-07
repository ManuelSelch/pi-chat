import { useState } from "react";
import { formatCost, formatTokens } from "../lib/format.js";
import type { ChartSeries, Metric } from "../lib/usage-view.js";

/** Today: one merged hourly chart, stacked by the selected dimension's series. */
export function StackedHourChart({ buckets, series, metric }: { buckets: string[]; series: ChartSeries[]; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = buckets.map((_, index) => series.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const active = hover ?? totals.length - 1;
  return (
    <>
      <div className="flex min-h-4 items-baseline gap-3 text-[11px] tabular-nums text-(--mantine-color-dimmed)" aria-live="polite">
        <span className="text-(--mantine-color-text)">{buckets[active] ?? ""}</span>
        <span className="text-(--mantine-color-text)">{metric === "cost" ? formatCost(totals[active] ?? 0) : formatTokens(totals[active] ?? 0)}</span>
      </div>
      <div className="flex h-[140px] items-stretch gap-0.5 border-b border-(--mantine-color-default-border) pt-1.5" onMouseLeave={() => setHover(null)} role="img" aria-label="Hourly usage stacked by the selected breakdown">
        {buckets.map((bucket, index) => (
          <div key={bucket} className="flex min-w-0.5 flex-1 flex-col" data-hovered={hover === index} onMouseEnter={() => setHover(index)}>
            <div className="flex min-h-0 flex-1 items-end">
              <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-[3px]" style={{ height: `${Math.max((totals[index]! / max) * 100, 1.5)}%`, filter: hover === index ? "brightness(1.12)" : undefined }}>
                {series.map((entry) => <span key={entry.key} className="block min-h-0" style={{ flexGrow: entry.values[index] ?? 0, background: entry.color }} />)}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="grid text-[10px] tabular-nums text-(--mantine-color-dimmed)" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0,1fr))` }}>
        {buckets.map((bucket) => <span key={bucket} className="truncate text-center">{Number(bucket.slice(0, 2)) % 6 === 0 ? bucket : ""}</span>)}
      </div>
    </>
  );
}
