import { axisIndices, stackedAreaGeometry, type UsageRange } from "../lib/chart.js";
import { formatCost, formatTokens } from "../lib/format.js";
import type { ChartSeries, Metric } from "../lib/usage-view.js";

interface StackedAreaChartProps {
  range: UsageRange;
  buckets: string[];
  series: ChartSeries[];
  metric: Metric;
  label?: string;
  formatValue?(value: number): string;
  activeIndex: number | null;
  onActiveChange(index: number | null): void;
}

export function StackedAreaChart({ range, buckets, series, metric, activeIndex, onActiveChange, label = "Usage as stacked areas", formatValue }: StackedAreaChartProps) {
  const { totals, layers, hits } = stackedAreaGeometry(series, buckets.length);
  const value = activeIndex === null ? totals.reduce((sum, total) => sum + total, 0) : (totals[activeIndex] ?? 0);
  const format = formatValue ?? ((amount: number) => metric === "cost" ? formatCost(amount) : formatTokens(amount));
  const position = (index: number) => index / Math.max(buckets.length - 1, 1) * 100;

  return (
    <>
      <div role="status" aria-label="Chart total" aria-live="polite" className="flex min-h-4 items-baseline gap-3 text-[11px] tabular-nums">
        <span className="text-(--mantine-color-dimmed)">{activeIndex === null ? "Total" : buckets[activeIndex]}</span>
        <span>{format(value)}</span>
      </div>
      <div className="-mx-3.5 h-[140px] shrink-0 border-b border-(--mantine-color-default-border)">
        <svg className="block h-full w-full overflow-hidden" viewBox="0 0 700 140" preserveAspectRatio="none" role="group" aria-label={label} onMouseLeave={() => onActiveChange(null)}>
          {layers.map((layer) => (
            <g key={layer.key} aria-hidden="true">
              <path d={layer.area} fill={layer.color} fillOpacity={0.65} />
              <path d={layer.line} fill="none" stroke={layer.color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {buckets.map((bucket, index) => (
            <rect
              key={index}
              data-bucket-index={index}
              x={hits[index]!.x} y={0} width={hits[index]!.width} height={140}
              fill="transparent" tabIndex={0} role="img"
              aria-label={`${bucket}: ${format(totals[index] ?? 0)}`}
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
