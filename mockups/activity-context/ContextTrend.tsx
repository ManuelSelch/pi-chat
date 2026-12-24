import { useState } from "react";

type Sample = { peak: number; period: number };
const formatTokens = (value: number) => value < 10 ? `${value.toFixed(1)}k` : `${Math.round(value)}k`;

export function ContextTrend({ periods, sessions }: { periods: string[]; sessions: Sample[] }) {
  const [active, setActive] = useState<number | null>(null);
  const buckets = periods.map((label, index) => {
    const samples = sessions.filter(session => session.period === index);
    return { label, count: samples.length, mean: samples.length ? samples.reduce((sum, s) => sum + s.peak, 0) / samples.length : null };
  });
  const ceiling = Math.max(20, Math.ceil(Math.max(...buckets.map(b => b.mean ?? 0)) / 20) * 20);
  const x = (index: number) => 12 + index * 576 / (periods.length - 1);
  const y = (value: number) => 145 - value / ceiling * 125;
  const points = buckets.map(({ mean }, i) => mean === null ? null : `${x(i)},${y(mean)}`);
  const line = points.map((point, i) => point === null ? "" : `${points[i - 1] ? "L" : "M"}${point}`).join(" ");
  const bucket = active === null ? null : buckets[active];
  return <section className="panel-section" data-element="average-context-trend">
    <div className="section-head"><h2 className="section-title">Average session peak over time</h2><span className="section-title">Tokens</span></div>
    <div className="context-trend-layout">
      <div className="context-trend-scale context-caption" aria-hidden="true"><span>{ceiling}k</span><span>{ceiling / 2}k</span><span>0</span></div>
      <svg className="context-trend" viewBox="0 0 600 155" preserveAspectRatio="none" role="group" aria-label="Average peak context by period" onMouseLeave={() => setActive(null)}>
        {[20, 82.5, 145].map(y => <line key={y} x1={0} x2={600} y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 5" />)}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={20} y2={145} stroke="#8993a5" strokeDasharray="3 5" />}
        <path d={line} fill="none" stroke="#7eaafa" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {buckets.map(({ mean }, i) => mean !== null && <circle key={i} cx={x(i)} cy={y(mean)} r={i === active ? 6 : 3.5} fill="#7eaafa" />)}
        {buckets.map(({ label, mean, count }, i) => {
          const left = i ? (x(i - 1) + x(i)) / 2 : 0;
          const right = i < buckets.length - 1 ? (x(i) + x(i + 1)) / 2 : 600;
          const description = mean === null ? "no sampled sessions" : `${formatTokens(mean)} tokens, ${count} ${count === 1 ? "session" : "sessions"}`;
          return <rect key={i} x={left} y={0} width={right - left} height={155} fill="transparent" tabIndex={0} role="img"
            aria-label={`${label}: ${description}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />;
        })}
      </svg>
      <div className="context-trend-axis context-caption">
        {[0, Math.floor(periods.length / 2), periods.length - 1].map(i => <span key={i}>{periods[i]}</span>)}
      </div>
    </div>
    <div className="context-caption context-trend-detail">
      {bucket ? `${bucket.label}: ${bucket.mean === null ? "No sampled sessions" : `${formatTokens(bucket.mean)} tokens across ${bucket.count} ${bucket.count === 1 ? "session" : "sessions"}`}` : "One peak per session, grouped by when the peak was recorded"}
    </div>
  </section>;
}
