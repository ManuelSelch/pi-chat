import { hourBuckets, dayBuckets, allBuckets, bucketIndex } from "../../domain/aggregate.js";
import type { StatsIndex, ActivityInvocationRecord } from "../../vendor/pi-stats/types.js";
import type { ActivityRange, ActivityScope, ActivitySnapshot } from "../contract.js";
import { aggregateContext } from "./context.js";

const palette = ["#8b9baf", "#7bbda4", "#e8a05b", "#eb969b", "#7f9bd0", "#b79be0", "#6fb3b8", "#c9a06a"];
function color(key: string): string {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length]!;
}
function label(key: string): string {
  const name = key.split(/[\\/]/).findLast(part => part.length > 0) || key || "unknown";
  return name === "manuelselch" ? "Quick Chats" : name;
}

/** Scope first; copied fork ids deduplicate only inside the selected history. */
export function aggregateActivity(index: StatsIndex, keys: ReadonlyMap<string, string>, scope: ActivityScope, range: ActivityRange, now: number): ActivitySnapshot {
  const project = (cwd: string) => keys.get(cwd) ?? cwd;
  const sessions = index.sessions.filter(session => scope.kind === "all" || (scope.kind === "session" ? session.path === scope.sessionPath : project(session.cwd) === scope.project));
  const messages = new Map<string, { timestamp: number; role: "user" | "assistant"; durationMs?: number }>();
  const invocations = new Map<string, ActivityInvocationRecord & { project: string }>();
  for (const session of sessions) {
    for (const record of session.activityMessages) {
      const previous = messages.get(record.fingerprint);
      // A copied fork entry may predate the recorded duration; keep whichever copy has one.
      if (!previous || (previous.durationMs === undefined && record.durationMs !== undefined)) messages.set(record.fingerprint, record);
    }
    for (const record of session.activityInvocations) {
      const previous = invocations.get(record.fingerprint);
      const durationMs = record.durationMs ?? previous?.durationMs;
      if (!previous || (record.requested && !previous.requested)) invocations.set(record.fingerprint, { ...record, project: project(session.cwd), isError: record.isError || previous?.isError === true, ...(durationMs === undefined ? {} : { durationMs }) });
      else {
        previous.isError ||= record.isError;
        previous.durationMs ??= record.durationMs;
      }
    }
  }
  let earliest = now;
  for (const record of [...messages.values(), ...invocations.values()]) earliest = Math.min(earliest, record.timestamp);
  const buckets = range === "today" ? hourBuckets(now) : range === "all" ? allBuckets(now, earliest) : dayBuckets(now, range === "7d" ? 7 : 30);
  if (range === "7d") for (const bucket of buckets) bucket.label = new Date(bucket.start).toLocaleDateString("en-US", { weekday: "short" });
  const zeros = () => new Array<number>(buckets.length).fill(0);
  // Project keys keep their existing UTF-16 order regardless of locale.
  const availableProjects = [...new Set(index.sessions.map(session => project(session.cwd)))]
    .sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
    .map(key => ({ key, label: label(key) }));
  const slot = (timestamp: number) => timestamp < buckets[0]!.start || timestamp > now ? -1 : range === "today" ? new Date(timestamp).getHours() : bucketIndex(timestamp, buckets);
  const value: ActivitySnapshot = {
    buckets: buckets.map(bucket => bucket.label), totals: { human: 0, assistant: 0, toolCalls: 0, failed: 0 },
    messages: { human: zeros(), assistant: zeros(), toolCalls: zeros() },
    durations: { agent: zeros(), tool: zeros(), missingAgent: 0, missingTool: 0 }, tools: [], projects: [],
    context: aggregateContext(sessions, scope, slot, buckets.length, project, availableProjects),
    availableProjects,
    sessionCount: sessions.length, generatedAt: now,
  };
  for (const record of messages.values()) {
    const i = slot(record.timestamp);
    if (i < 0) continue;
    const kind = record.role === "user" ? "human" : "assistant";
    value.totals[kind]++;
    value.messages[kind][i]!++;
    if (record.role === "assistant") {
      if (record.durationMs === undefined) value.durations.missingAgent++;
      else value.durations.agent[i]! += record.durationMs;
    }
  }
  const tools = new Map<string, ActivitySnapshot["tools"][number]>();
  const projects = new Map<string, ActivitySnapshot["projects"][number]>();
  for (const record of invocations.values()) {
    const i = slot(record.timestamp);
    if (i < 0) continue;
    value.totals.toolCalls++;
    value.messages.toolCalls[i]!++;
    if (record.isError) value.totals.failed++;
    if (record.durationMs === undefined) value.durations.missingTool++;
    else value.durations.tool[i]! += record.durationMs;
    for (const [map, key, name] of [[tools, record.toolName, record.toolName], [projects, record.project, label(record.project)]] as const) {
      let row = map.get(key);
      if (!row) { row = { key, label: name, color: color(key), calls: zeros(), failed: zeros() }; map.set(key, row); }
      row.calls[i]!++;
      if (record.isError) row.failed[i]!++;
    }
  }
  const sort = (map: typeof tools) => [...map.values()].sort((a,b) => a.key.localeCompare(b.key));
  value.tools = sort(tools);
  value.projects = sort(projects);
  return value;
}
