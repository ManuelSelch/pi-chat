import { useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { Button, SegmentedControl, Text } from "@mantine/core";
import { IconAlertTriangle, IconChartHistogram } from "@tabler/icons-react";
import { useUsage } from "../hooks/use-usage.js";
import { cacheHitRate, formatCost, formatCount, formatTokens, totalTokens } from "../lib/format.js";
import { chartHeading, collapseRows, collapseSeries, type Dimension, type Metric } from "../lib/usage-view.js";
import { BreakdownList } from "./BreakdownList.js";
import { StackedAreaChart } from "./StackedAreaChart.js";

type Range = "today" | "7d" | "30d" | "all";
const GRID_MAX = 5;

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-px bg-(--mantine-color-default) px-3 py-2.5">
      <span className="text-[17px] leading-tight font-semibold tabular-nums">{value}</span>
      <span className="text-[10px] tracking-[0.06em] text-(--mantine-color-dimmed) uppercase">{label}</span>
    </div>
  );
}

export function UsagePanel({ renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
  const { state, refresh, canRefresh } = useUsage();
  const [range, setRange] = useState<Range>("7d");
  const [metric, setMetric] = useState<Metric>("tokens");
  const [dimension, setDimension] = useState<Dimension>("project");
  const [activeBucket, setActiveBucket] = useState<number | null>(null);

  const toolbar = renderToolbar(<RefreshAction label="Rescan sessions" retryLabel="Retry usage" disabled={!canRefresh}
    state={!canRefresh || state.status === "ready" ? "idle" : state.status} onRefresh={refresh}/>);
  if (state.status === "loading") {
    return <>{toolbar}
      <div className="flex min-h-0 flex-1 items-center justify-center" role="status" aria-label="Loading usage" aria-busy="true">
        <Text size="xs" c="dimmed">Loading usage…</Text>
      </div>
    </>;
  }

  if (state.status === "error") {
    return <>{toolbar}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-7 text-center text-(--mantine-color-dimmed)" role="alert">
        <IconAlertTriangle size={22} />
        <Text fw={500} size="sm">Could not read usage</Text>
        <Text size="xs" c="dimmed">{state.message}</Text>
        <Button size="compact-xs" variant="subtle" disabled={!canRefresh} onClick={refresh}>Retry scan</Button>
      </div>
    </>;
  }

  const snapshot = state.value;
  if (snapshot.meta.sessionCount === 0 || snapshot.ranges.all.totals.calls === 0) {
    return <>{toolbar}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-7 text-center text-(--mantine-color-dimmed)">
        <IconChartHistogram size={22} />
        <Text fw={500} size="sm">No usage yet</Text>
        <Text size="xs" c="dimmed">Totals appear once a session records a model response.</Text>
      </div>
    </>;
  }

  const view = snapshot.ranges[range];
  const totals = view.totals;
  const chartSeries = collapseSeries(view, dimension, metric, GRID_MAX);
  const bucket = activeBucket !== null && activeBucket < view.buckets.length ? activeBucket : null;
  const rows = collapseRows(view, dimension, GRID_MAX, bucket, metric);
  const truncated = view.seriesTotal[dimension] > GRID_MAX;

  return <>{toolbar}
    <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden">
      <div role="region" aria-label="Usage content" className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-3.5 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          size="xs"
          value={range}
          onChange={(value) => { setActiveBucket(null); setRange(value as Range); }}
          aria-label="Time range"
          data={[{ label: "Today", value: "today" }, { label: "7d", value: "7d" }, { label: "30d", value: "30d" }, { label: "All", value: "all" }]}
        />
        <div className="flex items-center gap-1.5">
          <SegmentedControl
            size="xs"
            value={metric}
            onChange={(value) => setMetric(value as Metric)}
            aria-label="Chart metric"
            data={[{ label: "Tokens", value: "tokens" }, { label: "Cost", value: "cost" }]}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-(--mantine-color-default-border) bg-(--mantine-color-default-border) @min-[560px]:grid-cols-4">
        <Kpi label="tokens" value={formatTokens(totalTokens(totals))} />
        <Kpi label="cost" value={formatCost(totals.cost)} />
        <Kpi label="calls" value={formatCount(totals.calls)} />
        <Kpi label="cache hit" value={`${(cacheHitRate(totals) * 100).toFixed(1)}%`} />
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">
            {chartHeading(range, truncated, GRID_MAX)}
          </span>
          <SegmentedControl
            size="xs"
            value={dimension}
            onChange={(value) => { setActiveBucket(null); setDimension(value as Dimension); }}
            aria-label="Breakdown dimension"
            data={[{ label: "Model", value: "model" }, { label: "Provider", value: "provider" }, { label: "Project", value: "project" }]}
          />
        </div>
        <StackedAreaChart range={range} buckets={view.buckets} series={chartSeries} metric={metric} activeIndex={bucket} onActiveChange={setActiveBucket} />
      </section>

      <section role="region" aria-label="Usage breakdown" className="flex flex-col gap-2">
        <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">{bucket === null ? "Total breakdown" : `${view.buckets[bucket]} breakdown`}</span>
        <BreakdownList rows={rows} />
      </section>

      </div>
      <footer aria-label="Usage diagnostics" className="flex shrink-0 gap-3.5 border-t border-(--mantine-color-default-border) px-3.5 py-2.5 text-[10px] text-(--mantine-color-dimmed)">
        <span>{snapshot.meta.sessionCount} sessions</span>
        <span>{snapshot.meta.subagentSessionCount} subagents</span>
        <span>{snapshot.meta.currentStreak}-day streak</span>
      </footer>
    </div>
  </>;
}
