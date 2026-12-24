import { useState } from "react";
import { ActionIcon, Badge, Loader, SegmentedControl, Select, Text } from "@mantine/core";
import { IconActivity, IconRefresh, IconLayoutSidebarRight, IconAlertTriangle } from "@tabler/icons-react";
import { SidePanel } from "../token-usage-weekly/SidePanel";
import { ChatWorkspace } from "../token-usage-weekly/ChatWorkspace";
import { ActivityChart, type Series } from "../activity-duration-polish/ActivityChart";
import { colors, count, duration, makeData, sum, tools, type Range, type View } from "../activity-duration-polish/data";
import { ContextReport, contextProjects as projects } from "./ContextReport";

const query = new URLSearchParams(location.search);
function Kpi({label, value}: {label: string; value: string}) {
  return <div className="kpi"><span className="kpi-value">{value}</span><span className="kpi-label">{label}</span></div>;
}
export function ActivityMockup() {
  const [expanded, setExpanded] = useState(query.get("panel") !== "split");
  const [open, setOpen] = useState(true);
  return <>
    {!expanded && <header className="shell-header"><Text fw={600} size="sm">Pi Chat</Text><Text size="xs" c="dimmed">pi-chat</Text>
      <div className="shell-actions"><Badge variant="outline" color="gray" size="xs">Mockup</Badge>
      {!open && <ActionIcon aria-label="Open Activity" variant="subtle" color="gray" onClick={() => setOpen(true)}><IconLayoutSidebarRight size={18}/></ActionIcon>}</div>
    </header>}
    <div className="parallel-workspace" data-panel-open={open} data-expanded={expanded && open}>
      {(!expanded || !open) && <ChatWorkspace />}
      {open && <SidePanel icon={<IconActivity size={16}/>} label="Activity" expanded={expanded} onToggleExpand={() => setExpanded(!expanded)} onClose={() => {setOpen(false); setExpanded(false);}}>
        <ActivityPanel />
      </SidePanel>}
    </div>
  </>;
}
function ActivityPanel() {
  const [view, setView] = useState<View | "context">("context");
  const [range, setRange] = useState<Range>("7d");
  const [scope, setScope] = useState("all");
  const [metric, setMetric] = useState("calls");
  const [group, setGroup] = useState("tool");
  const [refresh, setRefresh] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [state, setState] = useState(query.get("state") ?? "populated");
  const unknown = query.get("state") === "unknown";
  const data = makeData(range, refresh).map(bucket => ({
    ...bucket,
    projects: projects.map((_, i) => bucket.projects[i] ?? {
      calls: [0,0,0,0], failures: [0,0,0,0], agent: 0, tool: 0, human: 0, assistant: 0,
    }),
  }));
  // Current session uses a deterministic subset of pi-chat activity, not real session telemetry.
  const selected = data.map(b => ({...b, projects: b.projects.map((p,i) =>
    scope === "all" || scope === projects[i] ? p
      : scope === "session" && i === 0 ? {...p, calls: p.calls.map(n => Math.floor(n / 4)), failures: p.failures.map(n => Math.floor(n / 4)), agent: p.agent / 4, tool: p.tool / 4, human: Math.floor(p.human / 4), assistant: Math.floor(p.assistant / 4)}
      : {calls: [0,0,0,0], failures:[0,0,0,0], agent:0, tool:0, human:0, assistant:0})}));
  const calls = selected.map(b => sum(b.projects.flatMap(p => p.calls)));
  const failures = selected.map(b => sum(b.projects.flatMap(p => p.failures)));
  const agent = selected.map(b => sum(b.projects.map(p => p.agent)));
  const elapsed = selected.map(b => sum(b.projects.map(p => p.tool)));
  const human = selected.map(b => sum(b.projects.map(p => p.human)));
  const assistant = selected.map(b => sum(b.projects.map(p => p.assistant)));
  let series: Series[];
  if (view === "time") series = [{label:"Agent (model)", color:colors[0], values:agent}, {label:"Tool execution", color:colors[1], values:elapsed}];
  else if (view === "messages") series = [{label:"Human messages",color:colors[2],values:human}, {label:"Assistant messages",color:colors[0],values:assistant}, {label:"Tool calls",color:colors[1],values:calls}];
  else series = (group === "project" ? projects : tools).map((label,i) => ({
    label, color:colors[i % colors.length], values:selected.map(b => group === "project"
      ? sum(metric === "failures" ? b.projects[i].failures : b.projects[i].calls)
      : sum(b.projects.map(p => (metric === "failures" ? p.failures : p.calls)[i]))),
  }));
  const fmt = view === "time" ? duration : count;
  const total = (values: number[]) => sum(values);
  const rows = series.map(s => ({...s, value:active === null ? total(s.values) : s.values[active]})).sort((a,b) => b.value-a.value);
  const max = Math.max(1,...rows.map(r => r.value));
  const refreshData = () => { setRefresh(n => n+1); setState("populated"); };
  const change = () => setActive(null);
  return <div className="usage-layout activity-layout">
    <div className="usage-panel">
      <div className="usage-toolbar">
        <SegmentedControl aria-label="Activity report" size="xs" value={view} data={[{label:"Tools",value:"tools"},{label:"Duration",value:"time"},{label:"Messages",value:"messages"},{label:"Context",value:"context"}]} onChange={v => {setView(v as View | "context"); change();}} />
        <div className="toolbar-right"><Badge variant="outline" color="gray" size="xs">Mockup</Badge><ActionIcon aria-label="Refresh activity" variant="subtle" color="gray" onClick={refreshData}><IconRefresh size={16}/></ActionIcon></div>
      </div>
      <div className="scope-toolbar">
        <SegmentedControl size="xs" aria-label="Time range" value={range} onChange={v => {setRange(v as Range); change();}} data={[{label:"Today",value:"today"},{label:"7d",value:"7d"},{label:"30d",value:"30d"},{label:"All",value:"all"}]}/>
        <Select size="xs" aria-label="Session or project" value={scope} allowDeselect={false} onChange={v => {setScope(v ?? "all"); change();}} data={[{label:"All projects",value:"all"},{label:"Current session",value:"session"},...projects.map(p => ({label:p,value:p}))]}/>
      </div>
      {view === "context" ? <ContextReport key={`${range}:${scope}:${refresh}`} range={range} scope={scope} empty={state === "empty"} />
      : state === "loading" ? <div className="panel-note" role="status"><Loader color="gray" size="sm"/><Text size="sm">Reading sessions…</Text></div>
      : state === "error" ? <div className="panel-note" role="alert"><IconAlertTriangle/><Text size="sm">Could not read activity</Text><ActionIcon aria-label="Retry" onClick={refreshData} variant="default"><IconRefresh size={16}/></ActionIcon></div>
      : state === "empty" ? <div className="panel-note"><IconActivity/><Text size="sm">No activity in this range</Text></div>
      : <>
        <div className={`kpi-strip${view === "time" ? " duration-totals" : ""}`}>
          {view === "tools" ? <><Kpi label="tool calls" value={count(total(calls))}/><Kpi label="failed" value={count(total(failures))}/><Kpi label="failure rate" value={`${(total(failures)/Math.max(total(calls),1)*100).toFixed(1)}%`}/><Kpi label="tools" value="4"/></>
          : view === "time" ? <><Kpi label="agent (model)" value={unknown ? "—" : duration(total(agent))}/><Kpi label="tool execution" value={unknown ? "—" : duration(total(elapsed))}/></>
          : <><Kpi label="human messages" value={count(total(human))}/><Kpi label="assistant messages" value={count(total(assistant))}/><Kpi label="tool calls" value={count(total(calls))}/></>}
        </div>
        {unknown && view === "time" ? <div className="panel-note"><IconActivity/><Text size="sm">Timing not recorded</Text><Text size="xs">Counts are available in Tools and Messages.</Text></div>
        : <>
          <section className="panel-section">
            <div className="section-head"><span className="section-title">{{today:"Today","7d":"Last 7 days","30d":"Last 30 days",all:"All time"}[range]}</span>
              {view === "tools" && <SegmentedControl size="xs" aria-label="Tool metric" value={metric} onChange={v => {setMetric(v); change();}} data={[{label:"Calls",value:"calls"},{label:"Failures",value:"failures"}]}/>}
            </div>
            {view === "tools" && <div className="group-toolbar"><SegmentedControl size="xs" aria-label="Group by" value={group} onChange={v => {setGroup(v); change();}} data={[{label:"Tool",value:"tool"},{label:"Project",value:"project"}]}/></div>}
            <ActivityChart buckets={selected.map(b => b.label)} series={series} time={view === "time"} active={active} onActive={setActive}/>
          </section>
          <section className="panel-section">
            <div className="section-head"><span className="section-title">{active === null ? "Total breakdown" : selected[active].label + " breakdown"}</span><span className="section-title">{view === "time" ? "Duration" : view === "tools" ? metric : "Count"}</span></div>
            <ul className="breakdown">{rows.map(row => <li className="breakdown-row" key={row.label}>
              <div className="breakdown-head"><span className="breakdown-label"><span className="swatch" style={{background:row.color}}/>{row.label}</span><span className="breakdown-total">{fmt(row.value)}</span></div>
              <div className="share-track"><div className="share-fill" style={{width:`${row.value/max*100}%`,background:row.color}}/></div>
            </li>)}</ul>
          </section>
        </>}
      </>}
    </div>
    <footer className="usage-footer"><span>Sample data</span><span aria-live="polite">{refresh ? `Refreshed ${refresh}×` : "Manual refresh"}</span></footer>
  </div>;
}
