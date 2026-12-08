import { axisIndices, lineGeometry, stackedAreaGeometry, type UsageRange } from "../lib/chart.js";
import { formatCost, formatTokens } from "../lib/format.js";
import type { ChartSeries, Metric } from "../lib/usage-view.js";

interface StackedAreaChartProps {
  range: UsageRange;
  buckets: string[];
  series: ChartSeries[];
  metric: Metric;
  label?: string;
  /** Lines keep disjoint series comparable without implying an additive total. */
  mode?: "stacked" | "lines";
  formatValue?(value: number): string;
  activeIndex: number | null;
  onActiveChange(index: number | null): void;
}

export function StackedAreaChart({ range, buckets, series, metric, activeIndex, onActiveChange, label = "Usage as stacked areas", mode = "stacked", formatValue }: StackedAreaChartProps) {
  const lines = mode === "lines";
  const stacked = stackedAreaGeometry(series, buckets.length);
  const { layers, hits } = lines ? lineGeometry(series, buckets.length) : stacked;
  const value = activeIndex === null ? stacked.totals.reduce((sum, total) => sum + total, 0) : (stacked.totals[activeIndex] ?? 0);
  const seriesValue = (values: number[]) => activeIndex === null ? values.reduce((sum, entry) => sum + entry, 0) : (values[activeIndex] ?? 0);
  const format = formatValue ?? ((amount: number) => metric === "cost" ? formatCost(amount) : formatTokens(amount));
  const position = (index: number) => index / Math.max(buckets.length - 1, 1) * 100;

  return (
    <>
      <div role="status" aria-label="Chart total" aria-live="polite" className="flex min-h-4 items-baseline gap-3 text-[11px] tabular-nums">
        <span className="text-(--mantine-color-dimmed)">{activeIndex === null ? (lines ? "Recorded" : "Total") : buckets[activeIndex]}</span>
        {lines
          ? series.map(entry => <span key={entry.key}><span className="text-(--mantine-color-dimmed)">{entry.label}</span> {format(seriesValue(entry.values))}</span>)
          : <span>{format(value)}</span>}
      </div>
      <div className="-mx-3.5 h-[140px] shrink-0 border-b border-(--mantine-color-default-border)">
        <svg className="block h-full w-full overflow-hidden" viewBox="0 0 700 140" preserveAspectRatio="none" role="group" aria-label={label} onMouseLeave={() => onActiveChange(null)}>
          {layers.map((layer) => (
            <g key={layer.key} aria-hidden="true">
              {!lines && <path d={layer.area} fill={layer.color} fillOpacity={0.65} />}
              <path d={layer.line} fill="none" stroke={layer.color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {buckets.map((bucket, index) => (
            <rect
              key={index}
              data-bucket-index={index}
              x={hits[index]!.x} y={0} width={hits[index]!.width} height={140}
              fill="transparent" tabIndex={0} role="img"
              aria-label={`${bucket}: ${lines ? series.map(entry => `${entry.label} ${format(entry.values[index] ?? 0)}`).join(", ") : format(stacked.totals[index] ?? 0)}`}
              className="cursor-crosshair outline-none focus-visible:outline-1 focus-visible:-outline-offset-3 focus-visible:outline-dashed focus-visible:outline-(--mantine-color-dimmed)"
              onMouseEnter={() => onActiveChange(index)}
              onFocus={() => onActiveChange(index)}
              onBlur={() => onActiveChange(null)}
            />
          ))}
        </svg>
      </div>
      <div className="relative h-3.5 text-[10px] tabular-nums text-(--mantine-color-dimmed)">
        {axisIndices(range, buckets.length).map((index) => (
          <span key={index} className={`absolute whitespace-nowrap ${activeIndex === index ? "font-semibold text-(--mantine-color-text)" : ""}`} style={{
            left: `${position(index)}%`,
            transform: `translateX(${index === 0 ? 0 : index === buckets.length - 1 ? -100 : -50}%)`,
          }}>{buckets[index]}</span>
        ))}
      </div>
    </>
  );
}
