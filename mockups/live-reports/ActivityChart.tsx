import { count, duration, sum } from "./data";
export interface Series { label: string; color: string; values: number[] }

/** Shared easing preserves bucket values without overshoot or crossing stacked bands. */
function smoothPath(points: { x: number; y: number }[]): string {
  if (!points.length) return "";
  let path = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1];
    const current = points[i];
    const third = (current.x - previous.x) / 3;
    path += ` C${previous.x + third},${previous.y} ${current.x - third},${current.y} ${current.x},${current.y}`;
  }
  return path;
}
export function ActivityChart({buckets, series, time, active, onActive}: {
  buckets: string[]; series: Series[]; time: boolean; active: number | null; onActive(value: number | null): void;
}) {
  const max = Math.max(1, ...buckets.map((_, i) => time
    ? Math.max(...series.map(s => s.values[i]))
    : sum(series.map(s => s.values[i]))));
  const x = (i: number) => i * 700 / Math.max(buckets.length - 1, 1);
  const y = (v: number) => 150 - v / max * 138;
  const cumulative = buckets.map(() => 0);
  const paths = series.map(s => {
    const bottom = [...cumulative];
    const top = s.values.map((v, i) => { cumulative[i] += v; return cumulative[i]; });
    const line = smoothPath(s.values.map((v, i) => ({ x: x(i), y: y(v) })));
    const upper = smoothPath(top.map((v, i) => ({ x: x(i), y: y(v) })));
    const lower = smoothPath(bottom.map((v, i) => ({ x: x(i), y: y(v) })).reverse());
    const area = `${upper} ${lower.replace(/^M/, "L")} Z`;
    return {...s, line, area};
  });
  const fmt = time ? duration : count;
  return <div className="activity-chart">
    <div className="chart-scale"><span>{fmt(max)}</span><span>{time ? "minutes" : "count"}</span></div>
    <svg viewBox="0 0 700 150" preserveAspectRatio="none" role="group" aria-label="Activity over time" onMouseLeave={() => onActive(null)}>
      {[0, 75, 150].map(y => <line key={y} x1="0" x2="700" y1={y} y2={y} stroke="#30313b" strokeDasharray="3 5" />)}
      {paths.map(s => <path key={s.label} d={time ? s.line : s.area} fill={time ? "none" : s.color} fillOpacity=".65" stroke={s.color} strokeWidth={time ? 2 : 1} vectorEffect="non-scaling-stroke" />)}
      {active !== null && <line x1={x(active)} x2={x(active)} y1="0" y2="150" stroke="#e5e5ed" strokeDasharray="3 3" />}
      {buckets.map((b,i) => <rect key={b} x={Math.max(0,x(i)-350/Math.max(buckets.length-1,1))} y="0" width={700/Math.max(buckets.length-1,1)} height="150" fill="transparent" tabIndex={0} role="img" aria-label={b + ": " + series.map(s => s.label + " " + fmt(s.values[i])).join(", ")} onMouseEnter={() => onActive(i)} onFocus={() => onActive(i)} onBlur={() => onActive(null)} />)}
    </svg>
    <div className="activity-axis">{buckets.map((b,i) => (buckets.length <= 7 || [0,Math.floor(buckets.length/2),buckets.length-1].includes(i)) && <span key={b} style={{left: `${x(i)/7}%`, transform: `translateX(${i === 0 ? 0 : i === buckets.length-1 ? -100 : -50}%)`}}>{b}</span>)}</div>
  </div>;
}
