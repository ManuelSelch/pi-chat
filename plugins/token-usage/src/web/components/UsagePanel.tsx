import { useState } from "react";
import { ActionIcon, SegmentedControl, Skeleton, Text } from "@mantine/core";
import { IconAlertTriangle, IconChartHistogram, IconRefresh } from "@tabler/icons-react";
import { useUsage } from "../hooks/use-usage.js";
import { cacheHitRate, formatCost, formatCount, formatTokens, totalTokens } from "../lib/format.js";
import { collapseRows, collapseSeries, type Dimension, type Metric } from "../lib/usage-view.js";
import { BreakdownList } from "./BreakdownList.js";
import { SparklineGrid } from "./SparklineGrid.js";
import { StackedHourChart } from "./StackedHourChart.js";

type Range = "today" | "7d" | "30d" | "all";
const GRID_MAX = 5;
const LIST_MAX = 8;

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-px bg-(--mantine-color-default) px-3 py-2.5">
      <span className="text-[17px] leading-tight font-semibold tabular-nums">{value}</span>
      <span className="text-[10px] tracking-[0.06em] text-(--mantine-color-dimmed) uppercase">{label}</span>
    </div>
  );
}

export function UsagePanel() {
  const { state, refresh } = useUsage();
  const [range, setRange] = useState<Range>("30d");
  const [metric, setMetric] = useState<Metric>("tokens");
  const [dimension, setDimension] = useState<Dimension>("model");

  if (state.status === "loading") {
    return (
      <div className="@container flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-3.5 pb-2" aria-busy="true">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Skeleton height={26} width={190} radius="sm" />
          <Skeleton height={26} width={110} radius="sm" />
        </div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-(--mantine-color-default-border) bg-(--mantine-color-default-border)">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} height={54} radius="sm" />)}
        </div>
        <Skeleton height={180} radius="sm" />
        <Skeleton height={150} radius="sm" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-7 text-center text-(--mantine-color-dimmed)" role="alert">
        <IconAlertTriangle size={22} />
        <Text fw={500} size="sm">Could not read usage</Text>
        <Text size="xs" c="dimmed">{state.message}</Text>
        <ActionIcon variant="default" aria-label="Retry scan" onClick={refresh}><IconRefresh size={16} /></ActionIcon>
      </div>
    );
  }

  const snapshot = state.value;
  if (snapshot.meta.sessionCount === 0 || snapshot.ranges.all.totals.calls === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-7 text-center text-(--mantine-color-dimmed)">
        <IconChartHistogram size={22} />
        <Text fw={500} size="sm">No usage yet</Text>
        <Text size="xs" c="dimmed">Totals appear once a session records a model response.</Text>
      </div>
    );
  }

  const view = snapshot.ranges[range];
  const totals = view.totals;
  const chartSeries = collapseSeries(view, dimension, metric, GRID_MAX);
  const rows = collapseRows(view, dimension, LIST_MAX);
  const truncated = view.seriesTotal[dimension] > GRID_MAX;

  return (
    <div className="@container flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-3.5 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          size="xs"
          value={range}
          onChange={(value) => setRange(value as Range)}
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
          <ActionIcon variant="subtle" color="gray" aria-label="Rescan sessions" onClick={refresh}><IconRefresh size={16} /></ActionIcon>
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
            {range === "today" ? "Hourly" : "Daily"}{truncated ? ` · top ${GRID_MAX - 1}` : ""}
          </span>
          <SegmentedControl
            size="xs"
            value={dimension}
            onChange={(value) => setDimension(value as Dimension)}
            aria-label="Breakdown dimension"
            data={[{ label: "Model", value: "model" }, { label: "Provider", value: "provider" }, { label: "Project", value: "project" }]}
          />
        </div>
        {range === "today"
          ? <StackedHourChart buckets={view.buckets} series={chartSeries} metric={metric} />
          : <SparklineGrid buckets={view.buckets} series={chartSeries} metric={metric} />}
      </section>

      <section className="flex flex-col gap-2">
        <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">Share</span>
        <BreakdownList rows={rows} />
      </section>

      <div className="mt-auto flex gap-3.5 border-t border-(--mantine-color-default-border) px-0.5 pt-2.5 pb-1 text-[10px] text-(--mantine-color-dimmed)">
        <span>{snapshot.meta.sessionCount} sessions</span>
        <span>{snapshot.meta.subagentSessionCount} subagents</span>
        <span>{snapshot.meta.currentStreak}-day streak</span>
      </div>
    </div>
  );
}
