import { useMemo, useState } from "react";
import { ActionIcon, SegmentedControl, Skeleton, Text } from "@mantine/core";
import { IconAlertTriangle, IconChartHistogram, IconRefresh } from "@tabler/icons-react";
import {
  buildUsageData,
  cacheHitRate,
  formatCost,
  formatCount,
  formatTokens,
  rangeTotals,
  RANGE_DAYS,
  totalTokens,
  type Dimension,
  type Metric,
  type Range,
  type Series,
} from "./data";
import { ShareBar, StackedAreaChart, type ChartSeries } from "./charts";

export type PanelState = "populated" | "loading" | "empty" | "error";

const DATA = buildUsageData();
const GRID_MAX = 5;
const LIST_MAX = 8;
const OTHER_COLOR = "#6b7686";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </div>
  );
}

/** A series reduced to the active range, with tokens or cost as the plotted values. */
interface RangeSeries {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  total: number;
  cost: number;
  values: number[];
}

interface RangeRow {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  total: number;
  cost: number;
  share: number;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function toRangeSeries(series: Series[], range: Range, metric: Metric, bucket: number | null): RangeSeries[] {
  return series.map((entry) => {
    const tokens = range === "today" ? entry.hourTokens : entry.tokens.slice(-RANGE_DAYS[range]);
    const cost = range === "today" ? entry.hourCost : entry.cost.slice(-RANGE_DAYS[range]);
    return {
      key: entry.key,
      label: entry.label,
      sublabel: entry.sublabel,
      color: entry.color,
      total: bucket === null ? sum(tokens) : (tokens[bucket] ?? 0),
      cost: bucket === null ? sum(cost) : (cost[bucket] ?? 0),
      values: metric === "tokens" ? tokens : cost,
    };
  });
}

/** Keep the top `maxTotal - 1` series and fold the rest into one aggregated "Other" series, so the grid is at most `maxTotal` charts wide. */
function collapseSeries(items: RangeSeries[], maxTotal: number): ChartSeries[] {
  const sorted = [...items].sort((a, b) => b.total - a.total);
  const toChart = ({ key, label, sublabel, color, values }: RangeSeries): ChartSeries => ({ key, label, sublabel, color, values });
  if (sorted.length <= maxTotal) return sorted.map(toChart);
  const head = sorted.slice(0, maxTotal - 1);
  const rest = sorted.slice(maxTotal - 1);
  const values = (head[0]?.values ?? []).map((_, index) => rest.reduce((total, item) => total + (item.values[index] ?? 0), 0));
  return [...head, { key: "__other__", label: `Other (${rest.length})`, color: OTHER_COLOR, total: 0, cost: 0, values }].map(toChart);
}

/** Rank rows and fold the tail into one "Other" row, so the list stays bounded. */
function collapseRows(items: RangeSeries[], max: number): RangeRow[] {
  const sorted = [...items].sort((a, b) => b.total - a.total);
  const bounded = sorted.length <= max
    ? sorted
    : [
        ...sorted.slice(0, max - 1),
        {
          key: "__other__",
          label: `Other (${sorted.length - (max - 1)})`,
          color: OTHER_COLOR,
          total: sum(sorted.slice(max - 1).map((row) => row.total)),
          cost: sum(sorted.slice(max - 1).map((row) => row.cost)),
          values: [],
        },
      ];
  const total = bounded.reduce((value, row) => value + row.total, 0) || 1;
  return bounded.map((row) => ({ key: row.key, label: row.label, sublabel: row.sublabel, color: row.color, total: row.total, cost: row.cost, share: row.total / total }));
}

function BreakdownList({ rows }: { rows: RangeRow[] }) {
  return (
    <ul className="breakdown">
      {rows.map((row) => (
        <li className="breakdown-row" key={row.key}>
          <div className="breakdown-head">
            <span className="breakdown-label">
              <span className="swatch" style={{ background: row.color }} />
              {row.label}
              {row.sublabel && <span className="breakdown-sublabel">{row.sublabel}</span>}
            </span>
            <span className="breakdown-figures">
              <span className="breakdown-total">{formatTokens(row.total)}</span>
              <span className="breakdown-cost">{formatCost(row.cost)}</span>
            </span>
          </div>
          <ShareBar share={row.share} color={row.color} label={row.label} />
        </li>
      ))}
    </ul>
  );
}

function bucketLabel(day: string, range: Range): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", range === "7d"
    ? { weekday: "short", timeZone: "UTC" }
    : { month: "short", day: "numeric", timeZone: "UTC" });
}

export function UsagePanel({ state }: { state: PanelState }) {
  const [range, setRange] = useState<Range>("7d");
  const [metric, setMetric] = useState<Metric>("tokens");
  const [dimension, setDimension] = useState<Dimension>("model");
  const [refreshKey, setRefreshKey] = useState(0);
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);

  const totals = useMemo(() => rangeTotals(DATA.days, range), [range]);
  const buckets = useMemo(
    () => (range === "today" ? DATA.hours : DATA.days.slice(-RANGE_DAYS[range]).map((day) => bucketLabel(day.day, range))),
    [range],
  );
  const rangeSeries = useMemo(() => toRangeSeries(DATA.series[dimension], range, metric, null), [dimension, range, metric]);
  const chartSeries = useMemo(() => collapseSeries(rangeSeries, GRID_MAX), [rangeSeries]);
  const rows = useMemo(() => collapseRows(toRangeSeries(DATA.series[dimension], range, metric, hoveredBucket), LIST_MAX), [dimension, range, metric, hoveredBucket]);

  if (state === "loading") {
    return (
      <div className="usage-panel" aria-busy="true">
        <div className="usage-toolbar">
          <Skeleton height={26} width={170} radius="sm" />
          <Skeleton height={26} width={110} radius="sm" />
        </div>
        <div className="kpi-strip">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} height={54} radius="sm" />)}
        </div>
        <Skeleton height={180} radius="sm" />
        <Skeleton height={150} radius="sm" />
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="panel-note" role="alert">
        <IconAlertTriangle size={22} />
        <Text fw={500} size="sm">Could not read usage</Text>
        <Text size="xs" c="dimmed">Session scan failed before any totals were produced.</Text>
        <ActionIcon variant="default" aria-label="Retry scan" onClick={() => setRefreshKey((key) => key + 1)}><IconRefresh size={16} /></ActionIcon>
      </div>
    );
  }

  if (state === "empty") {
    return (
      <div className="panel-note">
        <IconChartHistogram size={22} />
        <Text fw={500} size="sm">No usage yet</Text>
        <Text size="xs" c="dimmed">Totals appear once a session records a model response.</Text>
      </div>
    );
  }

  const truncated = DATA.series[dimension].length > GRID_MAX;

  return (
    <div className="usage-layout" data-refresh={refreshKey}>
      <div className="usage-panel">
      <div className="usage-toolbar">
        <SegmentedControl
          size="xs"
          value={range}
          onChange={(value) => { setHoveredBucket(null); setRange(value as Range); }}
          aria-label="Time range"
          data={[{ label: "Today", value: "today" }, { label: "7d", value: "7d" }, { label: "30d", value: "30d" }, { label: "All", value: "all" }]}
        />
        <div className="toolbar-right">
          <SegmentedControl
            size="xs"
            value={metric}
            onChange={(value) => setMetric(value as Metric)}
            aria-label="Chart metric"
            data={[{ label: "Tokens", value: "tokens" }, { label: "Cost", value: "cost" }]}
          />
          <ActionIcon variant="subtle" color="gray" aria-label="Rescan sessions" onClick={() => setRefreshKey((key) => key + 1)}>
            <IconRefresh size={16} />
          </ActionIcon>
        </div>
      </div>

      <div className="kpi-strip">
        <Metric label="tokens" value={formatTokens(totalTokens(totals))} />
        <Metric label="cost" value={formatCost(totals.cost)} />
        <Metric label="calls" value={formatCount(totals.calls)} />
        <Metric label="cache hit" value={`${(cacheHitRate(totals) * 100).toFixed(1)}%`} />
      </div>

      <section className="panel-section">
        <div className="section-head">
          <span className="section-title">{{ today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" }[range]}{truncated ? ` (top ${GRID_MAX - 1})` : ""}</span>
          <SegmentedControl
            size="xs"
            value={dimension}
            onChange={(value) => setDimension(value as Dimension)}
            aria-label="Breakdown dimension"
            data={[{ label: "Model", value: "model" }, { label: "Provider", value: "provider" }, { label: "Project", value: "project" }]}
          />
        </div>
        <StackedAreaChart buckets={buckets} series={chartSeries} metric={metric} activeIndex={hoveredBucket} onActiveChange={setHoveredBucket} />
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="section-title">{hoveredBucket === null ? "Total breakdown" : `${buckets[hoveredBucket]} breakdown`}</span>
        </div>
        <BreakdownList rows={rows} />
      </section>

      </div>
      <div className="usage-footer">
        <span>{DATA.sessionCount} sessions</span>
        <span>{DATA.subagentSessionCount} subagents</span>
        <span>{DATA.currentStreak}-day streak</span>
      </div>
    </div>
  );
}
