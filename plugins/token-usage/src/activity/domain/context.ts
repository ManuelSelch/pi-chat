import type { ActivityContext, ActivityScope } from "../contract.js";
import type { ActivityMessageRecord, SessionRecord } from "../../vendor/pi-stats/types.js";

type Call = NonNullable<ActivityMessageRecord["context"]> & { timestamp: number; slot: number };
type Peak = { project: string; peak: Call; cost: number | null };
type Project = { key: string; label: string };
const bands = [
  { label: "<16k", upper: 16_000 }, { label: "16–32k", upper: 32_000 },
  { label: "32–64k", upper: 64_000 }, { label: "64–128k", upper: 128_000 },
  { label: "128k+", upper: Infinity },
];

function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  const upper = values[mid]!;
  return values.length % 2 ? upper : values[mid - 1]! + (upper - values[mid - 1]!) / 2;
}

function recordedCost(calls: Iterable<Call>) {
  let total = 0;
  let found = false;
  for (const call of calls) {
    if (call.cost === undefined) return null;
    total += call.cost;
    found = true;
  }
  return found && Number.isFinite(total) ? total : null;
}

function measuredCalls(sessions: readonly SessionRecord[], slot: (timestamp: number) => number) {
  const calls = new Map<string, { call: Call; session: SessionRecord }>();
  // Scope is already applied. Attribute copied calls to the oldest matching
  // saved session; a fork contributes a separate peak only from its own samples.
  const ordered = [...sessions].sort((a, b) => a.createdAt - b.createdAt || a.path.localeCompare(b.path));
  for (const session of ordered) {
    for (const { fingerprint, timestamp, context } of session.activityMessages) {
      if (!context) continue;
      const bucket = slot(timestamp);
      if (bucket < 0) continue;
      const previous = calls.get(fingerprint);
      if (previous) previous.call.cost ??= context.cost;
      else calls.set(fingerprint, { call: { ...context, timestamp, slot: bucket }, session });
    }
  }
  return calls.values();
}

function sessionPeaks(entries: Iterable<{ call: Call; session: SessionRecord }>, projectKey: (cwd: string) => string) {
  const bySession = new Map<SessionRecord, { peak: Call; calls: Call[] }>();
  for (const { call, session } of entries) {
    const group = bySession.get(session);
    if (!group) bySession.set(session, { peak: call, calls: [call] });
    else {
      group.calls.push(call);
      if (call.tokens > group.peak.tokens || (call.tokens === group.peak.tokens && call.timestamp < group.peak.timestamp)) group.peak = call;
    }
  }
  return [...bySession].map(([session, group]): Peak => ({
    project: projectKey(session.cwd), peak: group.peak, cost: recordedCost(group.calls),
  }));
}

export function aggregateContext(
  sessions: readonly SessionRecord[], scope: ActivityScope, slot: (timestamp: number) => number,
  bucketCount: number, projectKey: (cwd: string) => string, projects: readonly Project[],
): ActivityContext {
  const entries = measuredCalls(sessions, slot);
  if (scope.kind === "session") {
    const ordered = Array.from(entries, ({ call }) => call).sort((a, b) => a.timestamp - b.timestamp);
    const calls = ordered.map(call => call.tokens);
    return { kind: "session", calls, peak: calls.length ? calls.reduce((a, b) => Math.max(a, b), 0) : null, cost: recordedCost(ordered) };
  }

  const peaks = sessionPeaks(entries, projectKey);
  const totals = new Map<string, number>();
  const periods = Array.from({ length: bucketCount }, () => ({ count: 0, sum: 0 }));
  const binPeaks: Peak[][] = bands.map(() => []);
  for (const entry of peaks) {
    totals.set(entry.project, (totals.get(entry.project) ?? 0) + 1);
    const period = periods[entry.peak.slot]!;
    period.count++;
    period.sum += entry.peak.tokens;
    binPeaks[bands.findIndex(band => entry.peak.tokens < band.upper)]!.push(entry);
  }

  const ranked = scope.kind === "all" ? [...totals].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)) : [];
  const top = ranked.slice(0, 5);
  const labels = new Map(projects.map(({ key, label }) => [key, label]));
  const groups = top.map(([key]) => labels.get(key) ?? key);
  if (ranked.length > top.length) groups.push("Other");
  const segments = new Map(ranked.map(([key], i) => [key, Math.min(i, 5)]));
  const values = peaks.map(entry => entry.peak.tokens);
  const middle = median(values);
  const middleCost = (samples: Peak[]) => median(samples.flatMap(sample => sample.cost === null ? [] : [sample.cost]));
  return {
    kind: "distribution", sampled: peaks.length,
    median: middle, p90: values[Math.ceil(values.length * .9) - 1] ?? null, medianCost: middleCost(peaks), groups,
    bands: bands.map(({ label }, i) => {
      const samples = binPeaks[i]!;
      const counts = groups.map(() => 0);
      for (const sample of samples) {
        const segment = segments.get(sample.project);
        if (segment !== undefined) counts[segment]!++;
      }
      return { label, count: samples.length, medianCost: middleCost(samples), counts };
    }),
    trend: periods.map(({ count, sum }) => ({ count, mean: count ? sum / count : null })),
  };
}
