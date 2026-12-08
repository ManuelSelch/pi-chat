import type { ActivitySnapshot } from "../contract.js";

export type ActivityReport = "tools" | "messages";
export type ActivityMetric = "calls" | "failed";
export type ActivityDimension = "tool" | "project";
export interface ActivitySeries { key: string; label: string; color: string; values: number[] }
export const activityCount = (value: number): string => value.toLocaleString("en-US");
export const seriesTotal = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

export function activitySeries(snapshot: ActivitySnapshot, report: ActivityReport, dimension: ActivityDimension, metric: ActivityMetric): ActivitySeries[] {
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
