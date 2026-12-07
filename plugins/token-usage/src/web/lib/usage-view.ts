import type { RangeView, UsageSeries } from "../../contract.js";

export function chartHeading(range: "today" | "7d" | "30d" | "all", truncated: boolean, max: number): string {
  const label = { today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" }[range];
  return `${label}${truncated ? ` (top ${max - 1})` : ""}`;
}

export type Dimension = "model" | "provider" | "project";
export type Metric = "tokens" | "cost";

export interface ChartSeries {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  values: number[];
}

export interface RangeRow {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  total: number;
  cost: number;
  share: number;
}

const OTHER_COLOR = "#6b7686";

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function metricValues(series: UsageSeries, metric: Metric): number[] {
  return metric === "tokens" ? series.tokens : series.cost;
}

/** One range-wide grouping for both the stack and breakdown, never re-selected on hover. */
function groupedSeries(view: RangeView, dimension: Dimension, metric: Metric, max: number): UsageSeries[] {
  const other = view.series[dimension].find((entry) => entry.key === "__other__");
  const ranked = view.series[dimension]
    .filter((entry) => entry.key !== "__other__")
    .sort((a, b) => sum(metricValues(b, metric)) - sum(metricValues(a, metric)));
  const trueTotal = view.seriesTotal[dimension];
  if (trueTotal + (other ? 1 : 0) <= max) return [...ranked, ...(other ? [{ ...other, color: OTHER_COLOR }] : [])];
  const head = ranked.slice(0, max - 1);
  const tail = [...ranked.slice(max - 1), ...(other ? [other] : [])];
  const combine = (key: "tokens" | "cost") => view.buckets.map((_, index) => tail.reduce((total, entry) => total + (entry[key][index] ?? 0), 0));
  const count = trueTotal - head.length;
  return [...head, {
    key: "__other__", label: count > 0 ? `Other (${count})` : "Other", color: OTHER_COLOR,
    tokens: combine("tokens"), cost: combine("cost"),
  }];
}

export function collapseSeries(view: RangeView, dimension: Dimension, metric: Metric, max: number): ChartSeries[] {
  return groupedSeries(view, dimension, metric, max).map((series) => ({
    key: series.key, label: series.label, sublabel: series.sublabel, color: series.color, values: metricValues(series, metric),
  }));
}

/** Same named series and Other as the chart; only bucket values and ranking change on hover. */
export function collapseRows(view: RangeView, dimension: Dimension, max: number, bucket: number | null = null, metric: Metric = "tokens"): RangeRow[] {
  const value = (values: number[]): number => bucket === null ? sum(values) : (values[bucket] ?? 0);
  const rows = groupedSeries(view, dimension, metric, max)
    .map((series) => ({
      key: series.key, label: series.label, sublabel: series.sublabel, color: series.color,
      total: value(series.tokens), cost: value(series.cost),
    }))
    .sort((a, b) => a.key === "__other__" ? 1 : b.key === "__other__" ? -1 : b.total - a.total);
  const total = rows.reduce((amount, row) => amount + row.total, 0) || 1;
  return rows.map((row) => ({ ...row, share: row.total / total }));
}
