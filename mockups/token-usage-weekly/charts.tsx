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

interface StackedChartProps {
  buckets: string[];
  series: ChartSeries[];
  metric: Metric;
  activeIndex: number | null;
  onActiveChange(index: number | null): void;
}

function showBucketLabel(buckets: string[], index: number): boolean {
  if (/^\d{2}:/.test(buckets[index])) return index % 6 === 0 || index === buckets.length - 1;
  if (buckets.length <= 7) return true;
  return index === 0 || index === Math.floor((buckets.length - 1) / 2) || index === buckets.length - 1;
}

/** One merged bar chart, stacked by the selected dimension's series. */
export function StackedHourChart({ buckets, series, metric, activeIndex, onActiveChange }: StackedChartProps) {
  const totals = buckets.map((_, index) => series.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const value = activeIndex === null ? totals.reduce((sum, total) => sum + total, 0) : totals[activeIndex];
  return (
    <>
      <div className="hour-readout" aria-live="polite">
        <span>{activeIndex === null ? "Total" : buckets[activeIndex]}</span>
        <span className="hour-total">{metric === "cost" ? formatCost(value ?? 0) : formatTokens(value ?? 0)}</span>
      </div>
      <div className="hour-chart" onMouseLeave={() => onActiveChange(null)} role="group" aria-label="Usage stacked by the selected breakdown">
        {buckets.map((bucket, index) => (
          <div className="hour-col" key={bucket} data-hovered={activeIndex === index} role="img" tabIndex={0} aria-label={`${bucket}: ${metric === "cost" ? formatCost(totals[index]) : formatTokens(totals[index])}`} onMouseEnter={() => onActiveChange(index)} onFocus={() => onActiveChange(index)} onBlur={() => onActiveChange(null)}>
            <div className="hour-bar-area">
              <div className="hour-stack" style={{ height: `${Math.max((totals[index] / max) * 100, 1.5)}%` }}>
                {series.map((entry) => <span key={entry.key} className="hour-seg" style={{ flexGrow: entry.values[index] ?? 0, background: entry.color }} />)}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hour-axis" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0,1fr))` }}>
        {buckets.map((bucket, index) => <span key={bucket} className="hour-axis-label">{showBucketLabel(buckets, index) ? bucket : ""}</span>)}
      </div>
    </>
  );
}

/** Shared easing keeps stacked boundaries smooth without crossing or overshooting. */
function stackedBoundary(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  let path = `M${points[0].x},${points[0].y}`;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    const third = (current.x - previous.x) / 3;
    path += ` C${previous.x + third},${previous.y} ${current.x - third},${current.y} ${current.x},${current.y}`;
  }
  return path;
}

/** Smooth stacked bands pass through each bucket's exact values. */
export function StackedAreaChart({ buckets, series, metric, activeIndex, onActiveChange }: StackedChartProps) {
  const totals = buckets.map((_, index) => series.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const value = activeIndex === null ? totals.reduce((sum, total) => sum + total, 0) : totals[activeIndex];
  const x = (index: number) => (index / Math.max(buckets.length - 1, 1)) * 700;
  const y = (value: number) => 140 - (value / max) * 134;
  const cumulative = buckets.map(() => 0);
  const layers = [...series].reverse().map((entry) => {
    const bottom = [...cumulative];
    entry.values.forEach((value, index) => { cumulative[index] += value; });
    const top = stackedBoundary(cumulative.map((value, index) => ({ x: x(index), y: y(value) })));
    const base = stackedBoundary(bottom.map((value, index) => ({ x: x(index), y: y(value) })).reverse());
    return { ...entry, area: `${top} ${base.replace(/^M/, "L")} Z`, line: top };
  });
  const format = (value: number) => metric === "cost" ? formatCost(value) : formatTokens(value);

  return (
    <>
      <div className="hour-readout" aria-live="polite">
        <span>{activeIndex === null ? "Total" : buckets[activeIndex]}</span>
        <span className="hour-total">{format(value ?? 0)}</span>
      </div>
      <svg className="stacked-area-chart" viewBox="0 0 700 140" preserveAspectRatio="none" role="group" aria-label="Usage as stacked areas" onMouseLeave={() => onActiveChange(null)}>
        {layers.map((layer) => (
          <g key={layer.key} aria-hidden="true">
            <path d={layer.area} fill={layer.color} fillOpacity={0.65} />
            <path d={layer.line} fill="none" stroke={layer.color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {buckets.map((bucket, index) => (
          <rect key={bucket} x={index === 0 ? 0 : (x(index - 1) + x(index)) / 2} y="0" width={700 / Math.max(buckets.length - 1, 1) / (index === 0 || index === buckets.length - 1 ? 2 : 1)} height="140" fill="transparent" tabIndex={0} role="img" aria-label={`${bucket}: ${format(totals[index])}`} onMouseEnter={() => onActiveChange(index)} onFocus={() => onActiveChange(index)} onBlur={() => onActiveChange(null)} />
        ))}
      </svg>
      <div className="area-axis">
        {buckets.map((bucket, index) => showBucketLabel(buckets, index) && <span key={bucket} data-active={activeIndex === index} style={{ left: `${(index / Math.max(buckets.length - 1, 1)) * 100}%`, transform: `translateX(${index === 0 ? 0 : index === buckets.length - 1 ? -100 : -50}%)` }}>{bucket}</span>)}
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
