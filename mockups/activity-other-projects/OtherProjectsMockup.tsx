import { useState } from "react";
import { Badge } from "@mantine/core";
import { IconActivity } from "@tabler/icons-react";
import { RateChart } from "../activity-failure-rate/RateChart";
import { days, formatRate, percentage, projects, summarize, type Counts, type Series } from "../activity-failure-rate/data";

const namedProjects: Series[] = [...projects, {
  label: "Workspace", color: "#bc9acb", buckets: [[1,35],[0,30],[2,34],[1,30],[1,40],[0,12],[0,15]],
}];
const smallerProjects: Series[] = [
  { label: "Sandbox", color: "#e5bf74", buckets: [[1,4],[2,5],[1,4],[3,5],[2,7],[1,4],[2,5]] },
  { label: "Build scripts", color: "#6b7686", buckets: [[0,2],[0,1],[0,2],[0,3],[1,2],[0,0],[0,4]] },
  { label: "API client", color: "#6b7686", buckets: [[0,0],[1,1],[0,0],[0,1],[0,1],[1,1],[0,1]] },
];
const projectsByVolume = [...namedProjects, ...smallerProjects].sort((a, b) => summarize(b.buckets)[1] - summarize(a.buckets)[1]);
const charted = projectsByVolume.slice(0, 5);
const count = (n: number) => n.toLocaleString("en-US");

function RateValues({ counts }: { counts: Counts }) {
  return <span className="breakdown-figures">
    <span className="breakdown-sublabel">{counts[1] ? <><span className="other-sr-only">{count(counts[0])} failed out of {count(counts[1])} calls</span><span aria-hidden="true">{count(counts[0])} / {count(counts[1])}</span></> : "No calls"}</span>
    <span className="breakdown-total">{formatRate(counts)}</span>
  </span>;
}

export function OtherProjectsMockup() {
  const [active, setActive] = useState<number | null>(null);
  const countsFor = (entry: Series) => active === null ? summarize(entry.buckets) : entry.buckets[active];
  const byRate = (a: Series, b: Series) => (percentage(countsFor(b)) ?? -1) - (percentage(countsFor(a)) ?? -1);

  return <main className="viewer" data-expanded="true">
    <header className="side-panel-header"><span className="panel-tab"><IconActivity size={16}/> Activity</span></header>
    <div className="usage-layout activity-layout">
      <div className="usage-panel">
        <div className="usage-toolbar"><Badge variant="light" color="gray">Tools</Badge><span className="section-title">All projects</span></div>
        <section className="panel-section">
          <div className="section-head"><span className="section-title">Last 7 days</span><span className="section-title">Top 5 projects by calls</span></div>
          <RateChart series={charted} active={active} onActive={setActive} />
        </section>
        <section className="panel-section" aria-label="Activity breakdown">
          <span className="section-title">{active === null ? "Total breakdown" : `${days[active]} breakdown`}</span>
          <ul className="breakdown">
            {[...projectsByVolume].sort(byRate).map(entry => <li className="breakdown-head" key={entry.label}>
              <span className="breakdown-label">{charted.includes(entry) && <span className="swatch" style={{ background: entry.color }} />}{entry.label}</span>
              <RateValues counts={countsFor(entry)} />
            </li>)}
          </ul>
        </section>
      </div>
      <footer className="usage-footer">Sample data</footer>
    </div>
  </main>;
}
