// Fake data shaped like the view model the production panel will build from
// @hank-warren/pi-stats (StatsIndex.usage + session cwd). Deterministic so the
// preview is stable across reloads.

export type Range = "today" | "7d" | "30d" | "all";
export type Dimension = "model" | "provider" | "project";
export type Metric = "tokens" | "cost";

export interface UsageTotals {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  cost: number;
  calls: number;
}

export interface DayDatum extends UsageTotals {
  day: string; // YYYY-MM-DD
  timestamp: number;
}

/** One line in the chart and one row in the breakdown list. */
export interface Series {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  /** Daily values, aligned to days[] (last 90). */
  tokens: number[];
  cost: number[];
  /** Hourly values for today, aligned to hours[] (24). */
  hourTokens: number[];
  hourCost: number[];
}

export interface UsageData {
  allTime: UsageTotals;
  days: DayDatum[];
  hours: string[];
  series: Record<Dimension, Series[]>;
  sessionCount: number;
  mainSessionCount: number;
  subagentSessionCount: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
}

export const RANGE_DAYS: Record<Exclude<Range, "today">, number> = { "7d": 7, "30d": 30, all: 90 };
export const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

const PALETTE = ["#8b9baf", "#7bbda4", "#e8a05b", "#eb969b", "#7f9bd0", "#b79be0", "#6fb3b8", "#c9a06a"];

export function emptyTotals(): UsageTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0, calls: 0 };
}

export function addTotals(target: UsageTotals, source: UsageTotals): void {
  target.input += source.input;
  target.output += source.output;
  target.cacheRead += source.cacheRead;
  target.cacheWrite += source.cacheWrite;
  target.reasoning += source.reasoning;
  target.cost += source.cost;
  target.calls += source.calls;
}

export function totalTokens(totals: UsageTotals): number {
  return totals.input + totals.output + totals.cacheRead + totals.cacheWrite;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitInt(total: number, weights: number[]): number[] {
  const sum = weights.reduce((value, weight) => value + weight, 0) || 1;
  const parts = weights.map((weight) => Math.round((total * weight) / sum));
  const drift = total - parts.reduce((value, part) => value + part, 0);
  if (parts.length) {
    let largest = 0;
    for (let index = 1; index < parts.length; index++) if (parts[index] > parts[largest]) largest = index;
    parts[largest] += drift;
  }
  return parts;
}

function splitFloat(total: number, weights: number[]): number[] {
  const sum = weights.reduce((value, weight) => value + weight, 0) || 1;
  return weights.map((weight) => (total * weight) / sum);
}

const ANCHOR = Date.parse("2026-12-07T12:00:00.000Z");
const DAY_MS = 86_400_000;
const TOTAL_DAYS = 90;

const MODELS: Array<{ provider: string; model: string; weight: number; costFactor: number }> = [
  { provider: "openai-codex", model: "gpt-6.1-sol", weight: 0.31, costFactor: 2.4 },
  { provider: "openai-codex", model: "gpt-6-luna", weight: 0.12, costFactor: 1.7 },
  { provider: "openrouter", model: "moonshotai/kimi-k3", weight: 0.22, costFactor: 0.65 },
  { provider: "openrouter", model: "deepseek/deepseek-v4.1-flash", weight: 0.16, costFactor: 0.42 },
  { provider: "claude-bridge", model: "claude-opus-5-5", weight: 0.13, costFactor: 3.1 },
  { provider: "ollama", model: "qwen3.6:35b", weight: 0.06, costFactor: 0 },
];

const PROJECTS: Array<{ label: string; weight: number; costFactor: number }> = [
  { label: "CSMM-Studiopilot-WS26", weight: 0.37, costFactor: 1.1 },
  { label: "pi-chat", weight: 0.28, costFactor: 2.1 },
  { label: "blueflow", weight: 0.14, costFactor: 0.9 },
  { label: "memory-md", weight: 0.11, costFactor: 0.5 },
  { label: "pi-session-analyzer", weight: 0.1, costFactor: 0.7 },
  { label: "worktree", weight: 0.06, costFactor: 1.3 },
  { label: "pipeline", weight: 0.05, costFactor: 0.8 },
  { label: "pi-browser-debug", weight: 0.04, costFactor: 0.6 },
  { label: "pi-verify", weight: 0.04, costFactor: 0.7 },
  { label: "pi-memory-md", weight: 0.03, costFactor: 0.5 },
  { label: "atlas", weight: 0.03, costFactor: 0.6 },
  { label: "docs-site", weight: 0.02, costFactor: 0.4 },
  { label: "lab", weight: 0.02, costFactor: 0.5 },
  { label: "scratch", weight: 0.02, costFactor: 0.4 },
];

function buildDays(): DayDatum[] {
  const random = mulberry32(20261207);
  const days: DayDatum[] = [];
  for (let offset = TOTAL_DAYS - 1; offset >= 0; offset--) {
    const timestamp = ANCHOR - offset * DAY_MS;
    const date = new Date(timestamp);
    const weekday = date.getUTCDay();
    const weekend = weekday === 0 || weekday === 6 ? 0.45 : 1;
    const rhythm = 0.7 + 0.5 * Math.sin(offset / 4.3);
    const spike = random() > 0.9 ? 1.9 + random() : 1;
    const scale = 18_000_000 * weekend * rhythm * spike * (0.65 + random() * 0.7);
    const cacheRead = Math.round(scale * (0.6 + random() * 0.08));
    const input = Math.round(scale * (0.2 + random() * 0.06));
    const output = Math.round(scale * (0.075 + random() * 0.03));
    const cacheWrite = Math.round(scale * (0.055 + random() * 0.02));
    const reasoning = Math.round(output * (0.2 + random() * 0.15));
    const calls = Math.max(4, Math.round((cacheRead + input + output) / 42_000));
    const tokens = cacheRead + input + output + cacheWrite;
    const cost = tokens * (0.28 / 1_000_000) + random() * 0.4;
    days.push({ day: date.toISOString().slice(0, 10), timestamp, input, output, cacheRead, cacheWrite, reasoning, calls, cost });
  }
  return days;
}

interface DailySeries {
  key: string;
  label: string;
  sublabel?: string;
  weight: number;
  tokens: number[];
  cost: number[];
}

/** Shape of a typical working day: quiet at night, busiest late morning and afternoon. */
function hourWeights(random: () => number): number[] {
  return HOURS.map((_, hour) => {
    const core = hour >= 9 && hour <= 19 ? 1 : hour >= 7 && hour <= 22 ? 0.45 : 0.08;
    return core * (0.5 + random() * 1.1);
  });
}

function buildDimensionSeries(days: DayDatum[]): Record<Dimension, Series[]> {
  const modelRandom = mulberry32(4242);
  const projectRandom = mulberry32(9001);

  const models: DailySeries[] = MODELS.map((entry) => ({
    key: `${entry.provider}/${entry.model}`,
    label: entry.model.split("/").pop() ?? entry.model,
    sublabel: entry.provider,
    weight: entry.weight,
    tokens: [],
    cost: [],
  }));
  const projects: DailySeries[] = PROJECTS.map((entry) => ({ key: entry.label, label: entry.label, weight: entry.weight, tokens: [], cost: [] }));
  const providers = new Map<string, DailySeries>();
  for (const entry of MODELS) {
    if (!providers.has(entry.provider)) providers.set(entry.provider, { key: entry.provider, label: entry.provider, weight: 0, tokens: [], cost: [] });
  }

  for (const day of days) {
    const dayTokens = totalTokens(day);
    const modelWeights = MODELS.map((entry) => entry.weight * (0.55 + modelRandom() * 0.9));
    const modelTokens = splitInt(dayTokens, modelWeights);
    const modelCost = splitFloat(day.cost, modelWeights.map((weight, index) => weight * MODELS[index].costFactor));
    models.forEach((series, index) => {
      series.tokens.push(modelTokens[index]);
      series.cost.push(modelCost[index]);
      const provider = providers.get(MODELS[index].provider)!;
      provider.tokens.push((provider.tokens.at(-1) ?? 0) + modelTokens[index]);
      provider.cost.push((provider.cost.at(-1) ?? 0) + modelCost[index]);
    });

    const projectWeights = PROJECTS.map((entry) => entry.weight * (0.5 + projectRandom() * 1.1));
    const projectTokens = splitInt(dayTokens, projectWeights);
    const projectCost = splitFloat(day.cost, projectWeights.map((weight, index) => weight * PROJECTS[index].costFactor));
    projects.forEach((series, index) => {
      series.tokens.push(projectTokens[index]);
      series.cost.push(projectCost[index]);
    });
  }

  const providerList = [...providers.values()].map((series) => ({
    ...series,
    weight: series.tokens.reduce((value, token) => value + token, 0),
  }));

  const withColors = (list: DailySeries[]): Series[] =>
    [...list]
      .sort((a, b) => b.weight - a.weight)
      .map((series, index) => ({
        key: series.key,
        label: series.label,
        sublabel: series.sublabel,
        color: PALETTE[index % PALETTE.length],
        tokens: series.tokens,
        cost: series.cost,
        hourTokens: [],
        hourCost: [],
      }));

  const modelSeries = withColors(models);
  const providerSeries = withColors(providerList);
  const projectSeries = withColors(projects);
  const lastIndex = days.length - 1;

  for (const [seed, list] of [[11, modelSeries], [22, providerSeries], [33, projectSeries]] as const) {
    const random = mulberry32(seed);
    for (const series of list) {
      const weights = hourWeights(random);
      series.hourTokens = splitInt(series.tokens[lastIndex] ?? 0, weights);
      series.hourCost = splitFloat(series.cost[lastIndex] ?? 0, weights);
    }
  }

  return { model: modelSeries, provider: providerSeries, project: projectSeries };
}

function computeStreaks(days: DayDatum[]): { activeDays: number; currentStreak: number; longestStreak: number } {
  let longest = 0;
  let run = 0;
  let activeDays = 0;
  for (const day of days) {
    const active = totalTokens(day) > 0;
    if (active) activeDays++;
    run = active ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let index = days.length - 1; index >= 0; index--) {
    if (totalTokens(days[index]) <= 0) break;
    current++;
  }
  return { activeDays, currentStreak: current, longestStreak: longest };
}

export function buildUsageData(): UsageData {
  const days = buildDays();
  const allTime = emptyTotals();
  for (const day of days) addTotals(allTime, day);
  const { activeDays, currentStreak, longestStreak } = computeStreaks(days);
  return {
    allTime,
    days,
    hours: HOURS,
    series: buildDimensionSeries(days),
    sessionCount: 214,
    mainSessionCount: 168,
    subagentSessionCount: 46,
    activeDays,
    currentStreak,
    longestStreak,
  };
}

export function rangeTotals(days: DayDatum[], range: Range): UsageTotals {
  const totals = emptyTotals();
  if (range === "today") {
    const today = days[days.length - 1];
    if (today) addTotals(totals, today);
    return totals;
  }
  for (const day of days.slice(-RANGE_DAYS[range])) addTotals(totals, day);
  return totals;
}

export function formatTokens(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return `${value}`;
}

export function formatCost(value: number): string {
  if (value >= 1000) return `$${(value / 1000).toFixed(2)}k`;
  return `$${value.toFixed(2)}`;
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function cacheHitRate(totals: UsageTotals): number {
  const denominator = totals.input + totals.cacheRead + totals.cacheWrite;
  return denominator > 0 ? totals.cacheRead / denominator : 0;
}
