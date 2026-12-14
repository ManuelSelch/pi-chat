import { days, formatRate, percentage, type Series } from "./data";

export function RateChart({ series, active, onActive }: {
  series: Series[]; active: number | null; onActive(value: number | null): void;
}) {
  const max = Math.min(100, Math.max(10, Math.ceil(Math.max(...series.flatMap(s => s.buckets.map(b => percentage(b) ?? 0))) / 10) * 10));
  const x = (i: number) => 50 + i * 100;
  const y = (value: number) => 145 - value / max * 138;
  return <div className="activity-chart" data-element="Project failure rate chart">
    <div className="chart-scale"><span>Failure rate (%)</span><span>{max}%</span></div>
    <svg viewBox="0 0 700 150" preserveAspectRatio="none" role="group" aria-label="Failure rate over time" onMouseLeave={() => onActive(null)}>
      {[0, max / 2, max].map(v => <line key={v} x1={0} x2={700} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="3 5" />)}
      {active !== null && <line x1={x(active)} x2={x(active)} y1={0} y2={150} stroke="var(--muted)" strokeDasharray="3 3" />}
      {series.map(s => {
        const rates = s.buckets.map(percentage);
        // Match Activity's eased curves: pass through each bucket without overshooting.
        const path = rates.map((v, i) => {
          if (v === null) return "";
          const previous = rates[i - 1];
          if (previous == null) return `M${x(i)},${y(v)}`;
          const third = (x(i) - x(i - 1)) / 3;
          return `C${x(i - 1) + third},${y(previous)} ${x(i) - third},${y(v)} ${x(i)},${y(v)}`;
        }).join(" ");
        return <g key={s.label}><path d={path} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          {rates.map((v, i) => v !== null && <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill={s.color} />)}
        </g>;
      })}
      {days.map((day, i) => <rect key={day} x={i * 100} y={0} width={100} height={150} fill="transparent" tabIndex={0} role="img"
        aria-label={`${day}: ${series.map(s => `${s.label} ${s.buckets[i][1] ? formatRate(s.buckets[i]) : "no calls"}`).join(", ")}`}
        onMouseEnter={() => onActive(i)} onFocus={() => onActive(i)} onBlur={() => onActive(null)} />)}
    </svg>
    <div className="activity-axis">{days.map((day, i) => <span key={day} style={{ left: `${x(i) / 7}%`, transform: "translateX(-50%)" }}>{day}</span>)}</div>
  </div>;
}
