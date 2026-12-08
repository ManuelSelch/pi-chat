import type { SessionRecord, StatsIndex, UsageRecord } from "../vendor/pi-stats/types.js";

/** Wire shape shared with the browser panel; mirrors the contract schemas. */
export interface UsageTotals {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  cost: number;
  calls: number;
}

export interface UsageSeries {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  tokens: number[];
  cost: number[];
}

export type Dimension = "model" | "provider" | "project";
export type RangeKey = "today" | "7d" | "30d" | "all";

export interface RangeView {
  totals: UsageTotals;
  buckets: string[];
  /** Distinct series before the top-N cap, so the client can label "Other (n)" honestly. */
  seriesTotal: Record<Dimension, number>;
  series: Record<Dimension, UsageSeries[]>;
}

export interface UsageSnapshot {
  ranges: Record<RangeKey, RangeView>;
  meta: {
    sessionCount: number;
    mainSessionCount: number;
    subagentSessionCount: number;
    currentStreak: number;
    generatedAt: number;
  };
}

/** A single recorded model call, flattened from a session or sidecar usage record. */
export interface UsagePoint {
  timestamp: number;
  provider: string;
  model: string;
  cwd: string;
  /** Canonical project key, normally the Git repository root; falls back to cwd. */
  project?: string;
  usage: UsageTotals;
}

const PALETTE = ["#8b9baf", "#7bbda4", "#e8a05b", "#eb969b", "#7f9bd0", "#b79be0", "#6fb3b8", "#c9a06a"];
const MAX_SERIES = 12;
/** pi-stats' synthetic model id for compaction/summary usage with no attributable model. */
const SUMMARY_MODEL_KEY = "Tools/summaries";
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function startOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function localDayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfLocalWeek(timestamp: number): number {
  const start = startOfLocalDay(timestamp);
  const date = new Date(start);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return date.getTime();
}

function startOfLocalMonth(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  date.setDate(1);
  return date.getTime();
}

function nextLocalMonth(timestamp: number): number {
  const date = new Date(timestamp);
  date.setDate(1);
  date.setMonth(date.getMonth() + 1);
  return date.getTime();
}

interface Bucket {
  label: string;
  start: number;
}

function dayLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function monthLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function hourBuckets(now: number): Bucket[] {
  const base = startOfLocalDay(now);
  return Array.from({ length: 24 }, (_, hour) => {
    const start = base + hour * HOUR_MS;
    return { label: `${pad(hour)}:00`, start };
  });
}

function shiftLocalDays(timestamp: number, days: number): number {
  const date = new Date(timestamp);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

export function dayBuckets(now: number, count: number): Bucket[] {
  const base = startOfLocalDay(now);
  return Array.from({ length: count }, (_, index) => {
    const start = shiftLocalDays(base, index - count + 1);
    return { label: dayLabel(start), start };
  });
}

function weekBuckets(now: number, earliest: number): Bucket[] {
  const buckets: Bucket[] = [];
  const end = startOfLocalDay(now);
  for (let start = startOfLocalWeek(earliest); start <= end; start = shiftLocalDays(start, 7)) {
    buckets.push({ label: dayLabel(start), start });
  }
  return buckets;
}

function monthBuckets(now: number, earliest: number): Bucket[] {
  const buckets: Bucket[] = [];
  const end = startOfLocalMonth(now);
  for (let start = startOfLocalMonth(earliest); start <= end; start = nextLocalMonth(start)) {
    buckets.push({ label: monthLabel(start), start });
  }
  return buckets;
}

export function allBuckets(now: number, earliest: number): Bucket[] {
  const spanDays = Math.round((startOfLocalDay(now) - startOfLocalDay(earliest)) / DAY_MS) + 1;
  if (spanDays <= 180) return dayBuckets(now, spanDays);
  if (spanDays <= 1095) return weekBuckets(now, earliest);
  return monthBuckets(now, earliest);
}

/** Find the interval directly: local days and weeks vary in length at DST changes. */
export function bucketIndex(timestamp: number, buckets: Bucket[]): number {
  let low = 0;
  let high = buckets.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (buckets[middle]!.start <= timestamp) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function emptyTotals(): UsageTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0, calls: 0 };
}

function addTotals(target: UsageTotals, source: UsageTotals): void {
  target.input += source.input;
  target.output += source.output;
  target.cacheRead += source.cacheRead;
  target.cacheWrite += source.cacheWrite;
  target.reasoning += source.reasoning;
  target.cost += source.cost;
  target.calls += source.calls;
}

function totalTokens(totals: UsageTotals): number {
  return totals.input + totals.output + totals.cacheRead + totals.cacheWrite;
}

function basename(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || trimmed || "unknown";
}

function seriesIdentity(dimension: Dimension, point: UsagePoint): { key: string; label: string; sublabel?: string } {
  if (dimension === "provider") {
    const provider = point.provider || "unknown";
    return { key: provider, label: provider };
  }
  if (dimension === "project") {
    const project = point.project ?? point.cwd ?? "unknown";
    const name = basename(project);
    return { key: project || "unknown", label: name === "manuelselch" ? "Quick Chats" : name };
  }
  const model = point.model || "unknown";
  const bare = model.split("/").pop() ?? model;
  const prefix = point.provider || model.split("/")[0] || "";
  return { key: model, label: bare, ...(prefix && prefix !== bare ? { sublabel: prefix } : {}) };
}

interface AccruingSeries {
  key: string;
  label: string;
  sublabel?: string;
  tokens: number[];
  cost: number[];
}

function buildRangeView(points: readonly UsagePoint[], buckets: Bucket[], now: number, range: RangeKey): RangeView {
  const totals = emptyTotals();
  const dimensions: Record<Dimension, Map<string, AccruingSeries>> = {
    model: new Map(),
    provider: new Map(),
    project: new Map(),
  };

  for (const point of points) {
    if (point.timestamp < buckets[0]!.start || point.timestamp > now) continue;
    // Today keeps 24 wall-clock slots: repeated DST hours combine in the same slot.
    const index = range === "today" ? new Date(point.timestamp).getHours() : bucketIndex(point.timestamp, buckets);
    addTotals(totals, point.usage);
    for (const dimension of ["model", "provider", "project"] as const) {
      const identity = seriesIdentity(dimension, point);
      let series = dimensions[dimension].get(identity.key);
      if (!series) {
        series = { ...identity, tokens: new Array(buckets.length).fill(0), cost: new Array(buckets.length).fill(0) };
        dimensions[dimension].set(identity.key, series);
      }
      series.tokens[index] = (series.tokens[index] ?? 0) + totalTokens(point.usage);
      series.cost[index] = (series.cost[index] ?? 0) + point.usage.cost;
    }
  }

  const ranked = (map: Map<string, AccruingSeries>): UsageSeries[] => {
    const entries = [...map.values()].map((series) => ({ series, total: series.tokens.reduce((sum, value) => sum + value, 0) }));
    // Unattributed summary usage is folded into Other instead of a fake model row.
    const unattributed = entries.filter((entry) => entry.series.key === SUMMARY_MODEL_KEY).map((entry) => entry.series);
    const list = entries
      .filter((entry) => entry.series.key !== SUMMARY_MODEL_KEY)
      .sort((a, b) => b.total - a.total)
      .map((entry) => entry.series);
    const capacity = list.length > MAX_SERIES ? MAX_SERIES - 1 : list.length;
    const head = list.slice(0, capacity).map((series, index) => ({ ...series, color: PALETTE[index % PALETTE.length]! }));
    const tail = [...list.slice(capacity), ...unattributed];
    if (tail.length === 0) return head;
    const length = head[0]?.tokens.length ?? tail[0]?.tokens.length ?? 0;
    return [
      ...head,
      {
        key: "__other__",
        label: "Other",
        color: "#6b7686",
        tokens: Array.from({ length }, (_, index) => tail.reduce((sum, series) => sum + (series.tokens[index] ?? 0), 0)),
        cost: Array.from({ length }, (_, index) => tail.reduce((sum, series) => sum + (series.cost[index] ?? 0), 0)),
      },
    ];
  };

  return {
    totals,
    buckets: buckets.map((bucket) => bucket.label),
    seriesTotal: {
      model: dimensions.model.size - (dimensions.model.has(SUMMARY_MODEL_KEY) ? 1 : 0),
      provider: dimensions.provider.size,
      project: dimensions.project.size,
    },
    series: { model: ranked(dimensions.model), provider: ranked(dimensions.provider), project: ranked(dimensions.project) },
  };
}

export interface UsageMeta {
  sessionCount: number;
  mainSessionCount: number;
  subagentSessionCount: number;
}

function currentStreak(active: ReadonlySet<string>, now: number): number {
  let streak = 0;
  for (let offset = 0; offset < 730; offset++) {
    const key = localDayKey(startOfLocalDay(now) - offset * DAY_MS);
    if (!active.has(key)) break;
    streak++;
  }
  return streak;
}

/** Pure aggregation of flat usage points into the panel's per-range view model. */
export function aggregateUsage(points: readonly UsagePoint[], meta: UsageMeta, now: number): UsageSnapshot {
  const today = startOfLocalDay(now);
  const ranges: Record<RangeKey, Bucket[]> = {
    today: hourBuckets(now),
    "7d": dayBuckets(now, 7).map((bucket) => ({ ...bucket, label: new Date(bucket.start).toLocaleDateString("en-US", { weekday: "short" }) })),
    "30d": dayBuckets(now, 30),
    all: allBuckets(now, points.length ? Math.min(...points.map((point) => point.timestamp)) : today),
  };

  const activeDays = new Set<string>();
  for (const point of points) if (totalTokens(point.usage) > 0) activeDays.add(localDayKey(point.timestamp));

  return {
    ranges: {
      today: buildRangeView(points, ranges.today, now, "today"),
      "7d": buildRangeView(points, ranges["7d"], now, "7d"),
      "30d": buildRangeView(points, ranges["30d"], now, "30d"),
      all: buildRangeView(points, ranges.all, now, "all"),
    },
    meta: { ...meta, currentStreak: currentStreak(activeDays, now), generatedAt: now },
  };
}

/** Flatten the vendored scan index into usage points, pairing each record with its session's project. */
export function usagePoints(index: StatsIndex, projectKey: (cwd: string) => string = (cwd) => cwd): UsagePoint[] {
  const points: UsagePoint[] = [];
  const push = (record: UsageRecord, cwd: string, project: string): void => {
    points.push({
      timestamp: record.timestamp,
      provider: record.provider ?? "",
      model: record.model,
      cwd,
      project,
      usage: { ...record.usage },
    });
  };
  for (const session of index.sessions as readonly SessionRecord[]) {
    const project = projectKey(session.cwd);
    for (const record of session.usage) push(record, session.cwd, project);
  }
  for (const record of index.usage) if (record.kind === "sidecar") push(record, "", "");
  return points;
}
