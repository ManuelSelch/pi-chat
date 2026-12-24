import { useState } from "react";
import { IconChartBar } from "@tabler/icons-react";
import { makeData, projects, type Range } from "../activity-duration-polish/data";
import { ContextTrend } from "./ContextTrend";

export const contextProjects = [...projects, "Studio Docs", "UI Lab", "Release Tools", "Sandbox"];
const projectColors = ["#739fec", "#62b9a2", "#ba95dc", "#e2af6d", "#d985a2"];
const otherColor = "#777d8e";
const bands = [
  { label: "<16k", low: 0, high: 16, counts: [3, 2, 8, 2, 1, 1, 1], cost: .12 },
  { label: "16–32k", low: 16, high: 32, counts: [15, 11, 6, 6, 4, 3, 2], cost: .38 },
  { label: "32–64k", low: 32, high: 64, counts: [16, 8, 2, 6, 5, 1, 1], cost: .91 },
  { label: "64–128k", low: 64, high: 128, counts: [8, 4, 0, 1, 3, 1, 0], cost: 2.43 },
  { label: "128k+", low: 128, high: 190, counts: [3, 1, 0, 0, 1, 0, 0], cost: 5.37 },
];

const tokens = (n: number) => `${Math.round(n)}k`;
const dollars = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
function percentile(values: number[], fraction: number) {
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1];
}

export function ContextReport({ range, scope, empty }: { range: Range; scope: string; empty: boolean }) {
  if (empty) return <div className="panel-note" role="status"><IconChartBar size={20} /><span>No recorded context samples in this range</span></div>;
  if (scope === "session") return <SessionContext range={range} />;
  return <SessionDistribution range={range} scope={scope} />;
}

function Stats({ stats }: { stats: [string, string][] }) {
  return <div className="kpi-strip context-stats" data-element="context-summary">
    {stats.map(([value, label]) => <div className="kpi" key={label}><span className="kpi-value">{value}</span><span className="kpi-label">{label}</span></div>)}
  </div>;
}

function SessionDistribution({ range, scope }: { range: Range; scope: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const scale = { today: .23, "7d": 1, "30d": 3.8, all: 8 }[range];
  const periods = makeData(range, 0).map(bucket => bucket.label);
  const rows = bands.map((band, bandIndex) => ({ ...band, sessions: contextProjects.flatMap((project, index) => {
    if (scope !== "all" && scope !== project) return [];
    const size = Math.round(band.counts[index] * scale);
    return Array.from({ length: size }, (_, i) => ({
      project,
      period: ((i * 13 + index * 7) % (periods.length - 2)) + (bandIndex > 1 ? 2 : 0),
      peak: band.low + (band.high - band.low) * (.13 + .75 * (i + .5) / size),
      cost: band.cost * (.55 + .9 * (i + .5) / size),
    }));
  }) }));
  const sessions = rows.flatMap(row => row.sessions);
  if (!sessions.length) return <div className="panel-note" role="status"><IconChartBar size={20} /><span>No recorded context samples in this range</span></div>;

  const ranked = contextProjects.map(project => ({ project, count: sessions.filter(s => s.project === project).length }))
    .filter(project => project.count > 0).sort((a, b) => b.count - a.count);
  const top = ranked.slice(0, 5);
  const groups = top.map(({ project }, i) => ({ name: project, color: projectColors[i], projects: [project] }));
  if (ranked.length > top.length) groups.push({ name: "Other", color: otherColor, projects: ranked.slice(5).map(entry => entry.project) });
  const visible = selected === null ? sessions : rows[selected].sessions;
  const max = Math.max(...rows.map(row => row.sessions.length));
  const showProjects = scope === "all";
  return <>
    <Stats stats={[[tokens(percentile(sessions.map(s => s.peak), .5)), "Median peak"], [tokens(percentile(sessions.map(s => s.peak), .9)), "90th percentile peak"], [String(sessions.length), "Sessions sampled"]]} />
    <section className="panel-section" data-element="peak-context-distribution">
      <div className="section-head"><h2 className="section-title">Peak context per session</h2><span className="section-title">Sessions</span></div>
      <div className="context-bars" role="group" aria-label="Sessions by peak context size">
        {rows.map(({ label, sessions: samples }, i) => {
          const segments = showProjects ? groups.map(group => ({ ...group, size: samples.filter(s => group.projects.includes(s.project)).length })).filter(group => group.size > 0) : [];
          const description = segments.map(group => `${group.name}: ${group.size}`).join(", ");
          return <button key={label} type="button" className="context-bin" aria-pressed={i === selected}
            aria-label={`${label} tokens, ${samples.length} sessions${description ? `; ${description}` : ""}`} onClick={() => setSelected(i === selected ? null : i)}>
            <span className="context-column" style={{ height: `${samples.length / max * 100}%` }}>
              <span className="context-bin-total">{samples.length}</span>
              <span className="context-stack" aria-hidden="true">{segments.map(group => <span key={group.name} style={{ flex: group.size, backgroundColor: group.color }} />)}</span>
            </span>
            <span className="context-bin-label">{label}</span>
          </button>;
        })}
      </div>
      {showProjects && <ul className="context-project-legend" aria-label="Projects by sampled session count" data-element="context-project-legend">
        {groups.map(group => <li key={group.name}><span className="context-project-swatch" style={{ backgroundColor: group.color }} />{group.name}</li>)}
      </ul>}
      <div className="context-caption">Tokens in the largest recorded model input for each session</div>
    </section>
    <section className="panel-section context-readout" data-element="cost-by-context-band" aria-live="polite">
      <div><h2 className="section-title">{selected === null ? "All context sizes" : `${rows[selected].label} tokens`}</h2><div className="context-caption">{visible.length} {visible.length === 1 ? "session" : "sessions"}</div></div>
      <div className="context-cost"><strong>{visible.length ? dollars(percentile(visible.map(s => s.cost), .5)) : "—"}</strong><div className="context-caption">Median recorded session cost</div></div>
    </section>
    <ContextTrend periods={periods} sessions={sessions} />
  </>;
}

const run = [12, 18, 24, 35, 40, 54, 72, 19, 28, 43, 52];

function SessionContext({ range }: { range: Range }) {
  const [active, setActive] = useState<number | null>(null);
  const start = range === "today" ? 6 : 0;
  const values = run.slice(start);
  const points = values.map((value, i) => ({ x: 14 + i * 572 / (values.length - 1), y: 145 - value / 80 * 125 }));
  return <>
    <Stats stats={[[tokens(Math.max(...values)), "Peak input"], [tokens(values.at(-1)!), "Latest input"], [dollars(start ? .61 : 1.24), "Recorded cost"]]} />
    <section className="panel-section" data-element="session-context-trend">
      <div className="section-head"><h2 className="section-title">Context by model call</h2><span className="section-title">{active === null ? "Input tokens" : `Call ${start + active + 1}: ${tokens(values[active])} tokens`}</span></div>
      <svg className="context-trend" viewBox="0 0 600 155" preserveAspectRatio="none" role="group" aria-label="Context size across recorded model calls" onMouseLeave={() => setActive(null)}>
        {[20, 82.5, 145].map(y => <line key={y} x1={0} x2={600} y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 5" />)}
        <polyline points={points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#7eaafa" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {points.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={i === active ? 7 : 4} fill="#7eaafa" tabIndex={0} role="img"
          aria-label={`Call ${start + i + 1}, ${tokens(values[i])} input tokens`} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onMouseEnter={() => setActive(i)} />)}
      </svg>
      <div className="context-trend-axis context-caption"><span>Call {start + 1}</span><span>Call {run.length}</span></div>
    </section>
  </>;
}
