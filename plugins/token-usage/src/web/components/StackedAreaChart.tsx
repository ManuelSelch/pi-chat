import { axisIndices, lineGeometry, stackedAreaGeometry, type UsageRange } from "../lib/chart.js";
import { formatCost, formatTokens } from "../lib/format.js";
import type { ChartSeries, Metric } from "../lib/usage-view.js";

interface LineSeries extends Omit<ChartSeries, "values"> {
  values: readonly (number | null)[];
  total: number | null;
}

type StackedAreaChartProps = {
  range: UsageRange;
  buckets: string[];
  metric: Metric;
  label?: string;
  hideReadout?: boolean;
  formatValue?(value: number): string;
  describePoint?(index: number): string;
  activeIndex: number | null;
  onActiveChange(index: number | null): void;
} & (
  | { mode?: "stacked"; series: ChartSeries[] }
  | { mode: "lines"; series: LineSeries[]; showScale?: boolean; showPoints?: boolean; missingLabel?: string }
);

export function StackedAreaChart(props: StackedAreaChartProps) {
  const { range, buckets, metric, activeIndex, onActiveChange, label = "Usage as stacked areas", formatValue } = props;
  const lines = props.mode === "lines" ? props : null;
  const stacked = props.mode !== "lines" ? stackedAreaGeometry(props.series, buckets.length) : null;
  const geometry = lines ? lineGeometry(lines.series, buckets.length, lines.showPoints) : null;
  const hits = geometry?.hits ?? stacked?.hits ?? [];
  const totals = stacked?.totals ?? [];
  const value = activeIndex === null ? totals.reduce((sum, total) => sum + total, 0) : (totals[activeIndex] ?? 0);
  const format = formatValue ?? ((amount: number) => metric === "cost" ? formatCost(amount) : formatTokens(amount));
  const readout = (value: number | null | undefined) => value == null ? (lines?.missingLabel ?? "—") : format(value);
  const position = (index: number) => index / Math.max(buckets.length - 1, 1) * 100;

  return (
    <>
      {!props.hideReadout && <div role="status" aria-label="Chart total" aria-live="polite" className="flex min-h-4 items-baseline gap-3 text-[11px] tabular-nums">
        <span className="text-(--mantine-color-dimmed)">{activeIndex === null ? (lines ? "Recorded" : "Total") : buckets[activeIndex]}</span>
        {lines
          ? lines.series.map(entry => <span key={entry.key}><span className="text-(--mantine-color-dimmed)">{entry.label}</span> {readout(activeIndex === null ? entry.total : entry.values[activeIndex])}</span>)
          : <span>{format(value)}</span>}
      </div>}
      {lines?.showScale && geometry && <div className="text-right text-[10px] tabular-nums text-(--mantine-color-dimmed)">
        {format(geometry.maximum)}
      </div>}
      <div className="-mx-3.5 h-[140px] shrink-0 border-b border-(--mantine-color-default-border)">
        <svg className="block h-full w-full overflow-hidden" viewBox="0 0 700 140" preserveAspectRatio="none" role="group" aria-label={label} onMouseLeave={() => onActiveChange(null)}>
          {stacked?.layers.map(layer => <g key={layer.key} aria-hidden="true">
            <path d={layer.area} fill={layer.color} fillOpacity={0.65} />
            <path d={layer.line} fill="none" stroke={layer.color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>)}
          {lines?.showPoints && activeIndex !== null && <line aria-hidden="true"
            x1={`${position(activeIndex)}%`} x2={`${position(activeIndex)}%`} y1={0} y2={140}
            className="stroke-(--mantine-color-dimmed)" strokeDasharray="3 3" />}
          {geometry?.layers.map(layer => <g key={layer.key} aria-hidden="true">
            {layer.line && <path d={layer.line} fill="none" stroke={layer.color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
            {layer.dots.map(point => <circle key={point.x} cx={point.x} cy={point.y} r={2.5} fill={layer.color} />)}
          </g>)}
          {buckets.map((bucket, index) => (
            <rect
              key={index}
              data-bucket-index={index}
              x={hits[index]!.x} y={0} width={hits[index]!.width} height={140}
              fill="transparent" tabIndex={0} role="img"
              aria-label={props.describePoint?.(index) ?? `${bucket}: ${lines ? lines.series.map(entry => `${entry.label} ${readout(entry.values[index])}`).join(", ") : format(totals[index] ?? 0)}`}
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
