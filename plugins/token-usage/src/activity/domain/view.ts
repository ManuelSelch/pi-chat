import type { ActivitySnapshot } from "../contract.js";

export type ActivityReport = "tools" | "duration" | "messages";
export type ActivityMetric = "calls" | "failed";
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

export function activitySeries(snapshot: ActivitySnapshot, report: ActivityReport, dimension: ActivityDimension, metric: ActivityMetric): ActivitySeries[] {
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
  const entries = (dimension === "tool" ? snapshot.tools : snapshot.projects)
    .map(entry => ({ key: entry.key, label: entry.label, color: entry.color, values: entry[metric] }))
    .sort((a, b) => seriesTotal(b.values) - seriesTotal(a.values) || a.key.localeCompare(b.key));
  if (entries.length <= 5) return entries;
  const tail = entries.slice(4);
  return [...entries.slice(0, 4), {
    key: "__other__", label: `Other (${tail.length})`, color: "#6b7686",
    values: snapshot.buckets.map((_, i) => tail.reduce((sum, entry) => sum + (entry.values[i] ?? 0), 0)),
  }];
}
