import type { ActivitySnapshot } from "../contract.js";

export type ActivityReport = "tools" | "duration" | "messages" | "context";
export type ActivityMetric = "calls" | "rate";
export type ActivityDimension = "tool" | "project";
export interface ActivitySeries { key: string; label: string; color: string; values: number[] }
export const activityCount = (value: number): string => value.toLocaleString("en-US");
export const seriesTotal = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

/** Recorded work durations use milliseconds, seconds, minutes, then hours. */
export function activityDuration(value: number): string {
  if (value < 1000) return `${Math.round(value)}ms`;
  const seconds = value / 1000;
  if (seconds < 60) return `${Number(seconds.toFixed(1))}s`;
  if (seconds >= 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${Math.round(seconds - minutes * 60)}s`;
}

/** Recorded versus missing timing, derived from counts and durations that share the same scope. */
export interface ActivityTiming {
  agent: number; tool: number;
  agentAvailable: boolean; toolAvailable: boolean; partial: boolean; unavailable: boolean;
}
export function activityTiming(snapshot: ActivitySnapshot): ActivityTiming {
  const missing = snapshot.durations;
  const agentTimed = snapshot.totals.assistant - missing.missingAgent;
  const toolTimed = snapshot.totals.toolCalls - missing.missingTool;
  const agentAvailable = agentTimed > 0;
  const toolAvailable = toolTimed > 0;
  return {
    agent: seriesTotal(missing.agent), tool: seriesTotal(missing.tool), agentAvailable, toolAvailable,
    partial: (agentTimed > 0 && missing.missingAgent > 0) || (toolTimed > 0 && missing.missingTool > 0),
    unavailable: !agentAvailable && !toolAvailable,
  };
}

// Assign one distinct chart color per visible project, rather than hashing to a shared palette.
const projectRateColors = ["#2771d2", "#b96b16", "#008168", "#a24aa5", "#68727f"] as const;
export const maxActivitySeries = projectRateColors.length;

function byCallVolume(entries: ActivitySnapshot["projects"]) {
  return [...entries].sort((a, b) => seriesTotal(b.calls) - seriesTotal(a.calls) || a.key.localeCompare(b.key));
}

function activityGroups(snapshot: ActivitySnapshot, dimension: ActivityDimension) {
  const entries = byCallVolume(dimension === "tool" ? snapshot.tools : snapshot.projects);
  if (entries.length <= maxActivitySeries) return entries;
  const tail = entries.slice(maxActivitySeries - 1);
  const sumBuckets = (metric: "calls" | "failed") =>
    snapshot.buckets.map((_, i) => tail.reduce((sum, entry) => sum + (entry[metric][i] ?? 0), 0));
  return [...entries.slice(0, maxActivitySeries - 1), {
    key: "__other__", label: `Other (${tail.length})`, color: "#6b7686",
    calls: sumBuckets("calls"), failed: sumBuckets("failed"),
  }];
}

function rate(failed: number, calls: number) {
  return calls === 0 ? null : failed / calls * 100;
}

export const activityPercentage = (value: number): string => `${value.toFixed(1)}%`;

export function activityRateSeries(snapshot: ActivitySnapshot, dimension: ActivityDimension) {
  const entries = dimension === "project"
    ? byCallVolume(snapshot.projects.filter(entry => entry.calls.some(count => count > 0)))
    : activityGroups(snapshot, dimension);
  return entries.map(({ key, label, color, calls, failed }, index) => {
    const buckets = calls.map((count, i) => ({ calls: count, failed: failed[i] ?? 0 }));
    const total = { calls: seriesTotal(calls), failed: seriesTotal(failed) };
    return {
      key, label, color: (dimension === "project" ? projectRateColors.at(index) : undefined) ?? color,
      buckets, total, charted: index < maxActivitySeries,
      values: buckets.map(counts => rate(counts.failed, counts.calls)),
      totalRate: rate(total.failed, total.calls),
    };
  });
}
export type ActivityRateSeries = ReturnType<typeof activityRateSeries>[number];

export function activitySeries(snapshot: ActivitySnapshot, report: ActivityReport, dimension: ActivityDimension): ActivitySeries[] {
  if (report === "context") return [];
  // Both duration series are disjoint by definition: model time excludes tool execution.
  if (report === "duration") return [
    { key: "agent", label: "Agent (model)", color: "#8b9baf", values: snapshot.durations.agent },
    { key: "tool", label: "Tool execution", color: "#7bbda4", values: snapshot.durations.tool },
  ];
  if (report === "messages") return [
    { key: "human", label: "Human messages", color: "#bc9acb", values: snapshot.messages.human },
    { key: "assistant", label: "Assistant messages", color: "#8b9baf", values: snapshot.messages.assistant },
    { key: "tools", label: "Tool calls", color: "#7bbda4", values: snapshot.messages.toolCalls },
  ];
  return activityGroups(snapshot, dimension)
    .map(({ key, label, color, calls }) => ({ key, label, color, values: calls }));
}
