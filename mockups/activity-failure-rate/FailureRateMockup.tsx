import { useState } from "react";
import { Badge, SegmentedControl } from "@mantine/core";
import { IconActivity } from "@tabler/icons-react";
import { ActivityChart } from "../activity-duration-polish/ActivityChart";
import { RateChart } from "./RateChart";
import { days, formatRate, percentage, projects, summarize, tools } from "./data";

const count = (value: number) => value.toLocaleString("en-US");
const totals = summarize(projects.flatMap(s => s.buckets));

export function FailureRateMockup() {
  const [dimension, setDimension] = useState("project");
  const [metric, setMetric] = useState("calls");
  const [active, setActive] = useState<number | null>(null);
  const series = dimension === "project" ? projects : tools;
  const rate = metric === "rate";
  const rows = series.map(s => ({ ...s, counts: active === null ? summarize(s.buckets) : s.buckets[active] }));
  rows.sort((a, b) => rate ? (percentage(b.counts) ?? -1) - (percentage(a.counts) ?? -1) : b.counts[1] - a.counts[1]);

  return <main className="viewer" data-expanded="true">
    <header className="side-panel-header"><span className="panel-tab"><IconActivity size={16}/> Activity</span></header>
    <div className="usage-layout activity-layout">
      <div className="usage-panel">
        <div className="usage-toolbar"><Badge variant="light" color="gray">Tools</Badge><span className="section-title">All projects</span></div>
        <div className="kpi-strip">{[
          ["Tool calls", count(totals[1])], ["Failed", count(totals[0])], ["Failure rate", formatRate(totals)], ["Tools", count(tools.length)],
        ].map(([label, value]) => <div className="kpi" key={label}><span className="kpi-value">{value}</span><span className="kpi-label">{label}</span></div>)}</div>
        <section className="panel-section">
          <div className="section-head"><span className="section-title">Last 7 days</span>
            <SegmentedControl size="xs" aria-label="Tool metric" data-element="Tool metric selector" value={metric}
              onChange={v => { setActive(null); setMetric(v); }} data={[{ label: "Calls", value: "calls" }, { label: "Failure rate", value: "rate" }]} />
          </div>
          <div className="group-toolbar"><SegmentedControl size="xs" aria-label="Group by" data-element="Group by selector" value={dimension}
            onChange={v => { setActive(null); setDimension(v); }} data={[{ label: "Tool", value: "tool" }, { label: "Project", value: "project" }]} /></div>
          {rate ? <RateChart series={series} active={active} onActive={setActive} />
            : <ActivityChart buckets={days} series={series.map(s => ({ ...s, values: s.buckets.map(b => b[1]) }))} time={false} active={active} onActive={setActive} />}
        </section>
        <section className="panel-section" data-element="Activity breakdown">
          <div className="section-head"><span className="section-title">{active === null ? "Total breakdown" : `${days[active]} breakdown`}</span></div>
          <ul className="breakdown">{rows.map(row => <li className="breakdown-row" key={row.label}>
            <div className="breakdown-head">
              <span className="breakdown-label"><span className="swatch" style={{ background: row.color }} />{row.label}</span>
              <span className="breakdown-figures">
                {rate && <span className="breakdown-sublabel" aria-label={row.counts[1] ? `${count(row.counts[0])} failed out of ${count(row.counts[1])} calls` : undefined}>{row.counts[1] ? `${count(row.counts[0])} / ${count(row.counts[1])}` : "No calls"}</span>}
                <span className="breakdown-total">{rate ? formatRate(row.counts) : count(row.counts[1])}</span>
              </span>
            </div>
          </li>)}</ul>
        </section>
      </div>
      <footer className="usage-footer">Sample data</footer>
    </div>
  </main>;
}
