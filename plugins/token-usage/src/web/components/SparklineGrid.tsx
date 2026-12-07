import { smoothLinePath } from "../lib/chart.js";
import { formatCost, formatTokens } from "../lib/format.js";
import type { ChartSeries, Metric } from "../lib/usage-view.js";

const WIDTH = 100;
const HEIGHT = 30;
const PAD = 2;

function Sparkline({ values, color, max }: { values: number[]; color: string; max: number }) {
  const count = values.length;
  const innerWidth = WIDTH - PAD * 2;
  const innerHeight = HEIGHT - PAD * 2;
  const points = values.map((value, index) => ({
    x: PAD + (count <= 1 ? innerWidth / 2 : (index / (count - 1)) * innerWidth),
    y: PAD + innerHeight * (1 - value / max),
  }));
  const line = smoothLinePath(points);
  const area = count > 0
    ? `${line} L${points[count - 1]!.x.toFixed(2)} ${(HEIGHT - PAD).toFixed(2)} L${points[0]!.x.toFixed(2)} ${(HEIGHT - PAD).toFixed(2)} Z`
    : "";
  return (
    <svg className="block h-[34px] w-full" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label="Trend">
      <path d={area} fill={color} fillOpacity={0.16} />
      <path d={line} style={{ stroke: color, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function SparklineGrid({ buckets, series, metric }: { buckets: string[]; series: ChartSeries[]; metric: Metric }) {
  const max = Math.max(...series.flatMap((entry) => entry.values), 1);
  const columns = Math.max(series.length, 1);
  return (
    <div className="grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>
      {series.map((entry) => {
        const total = entry.values.reduce((value, item) => value + item, 0);
        return (
          <div key={entry.key} className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-[2px]" style={{ background: entry.color }} />
              <span className="min-w-0 truncate text-[11px] text-(--mantine-color-text)">{entry.label}</span>
              <span className="ml-auto shrink-0 text-[11px] tabular-nums text-(--mantine-color-dimmed)">
                {metric === "cost" ? formatCost(total) : formatTokens(total)}
              </span>
            </div>
            <Sparkline values={entry.values} color={entry.color} max={max} />
          </div>
        );
      })}
      <div className="col-span-full flex justify-between gap-3 border-t border-(--mantine-color-default-border) pt-1.5 text-[10px] tabular-nums text-(--mantine-color-dimmed)">
        <span>{buckets[0] ?? ""}</span>
        <span>{buckets[Math.floor((buckets.length - 1) / 2)] ?? ""}</span>
        <span>{buckets[buckets.length - 1] ?? ""}</span>
      </div>
    </div>
  );
}
