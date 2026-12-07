import { useState } from "react";
import type { Metric } from "./data";
import { formatCost, formatTokens } from "./data";

export interface ChartSeries {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  values: number[];
}

const SPARK_WIDTH = 100;
const SPARK_HEIGHT = 30;
const SPARK_PAD = 2;

/** Monotone cubic interpolation (Fritsch-Carlson): smooth through every point without overshoot. */
function smoothLinePath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (n === 2) return `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const step = points[i + 1].x - points[i].x || 1;
    dx.push(step);
    slope.push((points[i + 1].y - points[i].y) / step);
  }

  const tangent: number[] = new Array(n);
  tangent[0] = slope[0];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) tangent[i] = 0;
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangent[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }
  tangent[n - 1] = slope[n - 2];

  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const magnitude = a * a + b * b;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangent[i] = scale * a * slope[i];
      tangent[i + 1] = scale * b * slope[i];
    }
  }

  let path = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const third = dx[i] / 3;
    const c1x = points[i].x + third;
    const c1y = points[i].y + tangent[i] * third;
    const c2x = points[i + 1].x - third;
    const c2y = points[i + 1].y - tangent[i + 1] * third;
    path += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return path;
}

function Sparkline({ values, color, max }: { values: number[]; color: string; max: number }) {
  const count = values.length;
  const innerWidth = SPARK_WIDTH - SPARK_PAD * 2;
  const innerHeight = SPARK_HEIGHT - SPARK_PAD * 2;
  const points = values.map((value, index) => ({
    x: SPARK_PAD + (count <= 1 ? innerWidth / 2 : (index / (count - 1)) * innerWidth),
    y: SPARK_PAD + innerHeight * (1 - value / max),
  }));
  const line = smoothLinePath(points);
  const area = count > 0
    ? `${line} L${points[count - 1].x.toFixed(2)} ${(SPARK_HEIGHT - SPARK_PAD).toFixed(2)} L${points[0].x.toFixed(2)} ${(SPARK_HEIGHT - SPARK_PAD).toFixed(2)} Z`
    : "";
  return (
    <svg className="sparkline" viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`} preserveAspectRatio="none" role="img" aria-label="Trend">
      <path d={area} fill={color} fillOpacity={0.16} />
      <path d={line} style={{ stroke: color }} vectorEffect="non-scaling-stroke" className="spark-line" />
    </svg>
  );
}

/** One axis for the whole row: labels at the left, centre and right edges. */
function SharedAxis({ buckets }: { buckets: string[] }) {
  const middle = Math.floor((buckets.length - 1) / 2);
  return (
    <div className="spark-axis">
      <span>{buckets[0] ?? ""}</span>
      <span>{buckets[middle] ?? ""}</span>
      <span>{buckets[buckets.length - 1] ?? ""}</span>
    </div>
  );
}

export function SparklineGrid({ buckets, series, metric }: { buckets: string[]; series: ChartSeries[]; metric: Metric }) {
  const max = Math.max(...series.flatMap((entry) => entry.values), 1);
  const columns = Math.max(series.length, 1);
  return (
    <div className="spark-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>
      {series.map((entry) => {
        const sum = entry.values.reduce((value, item) => value + item, 0);
        return (
          <div className="spark-facet" key={entry.key}>
            <div className="spark-head">
              <span className="swatch" style={{ background: entry.color }} />
              <span className="spark-label">{entry.label}</span>
              <span className="spark-value">{metric === "cost" ? formatCost(sum) : formatTokens(sum)}</span>
            </div>
            <Sparkline values={entry.values} color={entry.color} max={max} />
          </div>
        );
      })}
      <SharedAxis buckets={buckets} />
    </div>
  );
}

/** Today: one merged hourly chart, stacked by the selected dimension's series. */
export function StackedHourChart({ buckets, series, metric }: { buckets: string[]; series: ChartSeries[]; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = buckets.map((_, index) => series.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const active = hover ?? totals.length - 1;
  return (
    <>
      <div className="hour-readout" aria-live="polite">
        <span>{buckets[active] ?? ""}</span>
        <span className="hour-total">{metric === "cost" ? formatCost(totals[active] ?? 0) : formatTokens(totals[active] ?? 0)}</span>
      </div>
      <div className="hour-chart" onMouseLeave={() => setHover(null)} role="img" aria-label="Hourly usage stacked by the selected breakdown">
        {buckets.map((bucket, index) => (
          <div className="hour-col" key={bucket} data-hovered={hover === index} onMouseEnter={() => setHover(index)}>
            <div className="hour-bar-area">
              <div className="hour-stack" style={{ height: `${Math.max((totals[index] / max) * 100, 1.5)}%` }}>
                {series.map((entry) => <span key={entry.key} className="hour-seg" style={{ flexGrow: entry.values[index] ?? 0, background: entry.color }} />)}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hour-axis" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0,1fr))` }}>
        {buckets.map((bucket) => <span key={bucket} className="hour-axis-label">{Number(bucket.slice(0, 2)) % 6 === 0 ? bucket : ""}</span>)}
      </div>
    </>
  );
}

interface ShareBarProps {
  share: number;
  color: string;
  label: string;
}

export function ShareBar({ share, color, label }: ShareBarProps) {
  return (
    <div className="share-track" role="img" aria-label={`${label} share`}>
      <div className="share-fill" style={{ width: `${Math.max(share * 100, 1.5)}%`, background: color }} />
    </div>
  );
}
