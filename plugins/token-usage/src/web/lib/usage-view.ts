import type { RangeView, UsageSeries } from "../../contract.js";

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

/** Separate the server's optional tail aggregate from the identifiable series. */
function split(series: readonly UsageSeries[]): { rest: UsageSeries[]; other: UsageSeries | null } {
  const other = series.find((entry) => entry.key === "__other__") ?? null;
  return { rest: series.filter((entry) => entry.key !== "__other__"), other };
}

/** Top `maxTotal` charts: the top `maxTotal - 1` series plus one honest "Other (n)". */
export function collapseSeries(view: RangeView, dimension: Dimension, metric: Metric, maxTotal: number): ChartSeries[] {
  const trueTotal = view.seriesTotal[dimension];
  const { rest, other } = split(view.series[dimension]);
  const ranked = [...rest].sort((a, b) => sum(metricValues(b, metric)) - sum(metricValues(a, metric)));
  const toChart = (series: UsageSeries): ChartSeries => ({ key: series.key, label: series.label, sublabel: series.sublabel, color: series.color, values: metricValues(series, metric) });
  if (trueTotal <= maxTotal) {
    return [
      ...ranked.map(toChart),
      ...(other ? [{ key: "__other__", label: "Other", color: OTHER_COLOR, values: metricValues(other, metric) }] : []),
    ];
  }
  const head = ranked.slice(0, maxTotal - 1);
  const tail = [...ranked.slice(maxTotal - 1), ...(other ? [other] : [])];
  const length = head[0]?.tokens.length ?? other?.tokens.length ?? 0;
  const values = Array.from({ length }, (_, index) => tail.reduce((total, series) => total + (metricValues(series, metric)[index] ?? 0), 0));
  return [...head.map(toChart), { key: "__other__", label: `Other (${trueTotal - (maxTotal - 1)})`, color: OTHER_COLOR, values }];
}

/** Ranked share rows: the top `max - 1` series plus one "Other (n)". */
export function collapseRows(view: RangeView, dimension: Dimension, max: number): RangeRow[] {
  const trueTotal = view.seriesTotal[dimension];
  const { rest, other } = split(view.series[dimension]);
  const ranked = [...rest]
    .map((series) => ({ key: series.key, label: series.label, sublabel: series.sublabel, color: series.color, total: sum(series.tokens), cost: sum(series.cost) }))
    .sort((a, b) => b.total - a.total);
  const bounded = trueTotal <= max
    ? [
        ...ranked,
        ...(other ? [{ key: "__other__", label: "Other", color: OTHER_COLOR, total: sum(other.tokens), cost: sum(other.cost) }] : []),
      ]
    : [
        ...ranked.slice(0, max - 1),
        {
          key: "__other__",
          label: `Other (${trueTotal - (max - 1)})`,
          color: OTHER_COLOR,
          total: ranked.slice(max - 1).reduce((total, row) => total + row.total, 0) + (other ? sum(other.tokens) : 0),
          cost: ranked.slice(max - 1).reduce((total, row) => total + row.cost, 0) + (other ? sum(other.cost) : 0),
        },
      ];
  const total = bounded.reduce((value, row) => value + row.total, 0) || 1;
  return bounded.map((row) => ({ ...row, share: row.total / total }));
}
