import type { ActivityContext, ActivityRange, ActivityScope, ActivitySnapshot } from "../../../../activity/contract.js";

export type DurationFixture = "complete" | "mixed" | "unknown" | "long";

/**
 * Controlled transport values, independent of production aggregation.
 * Duration fixtures keep timed and untimed records consistent with the reported totals:
 * - complete: every record carries a duration.
 * - mixed: only one assistant message and two tool calls carry one.
 * - unknown: nothing carries a duration, so Duration must report unavailable timing.
 */
export function activityPanelFixture(scope: ActivityScope, range: ActivityRange, appended = false, duration: DurationFixture | null = null): ActivitySnapshot {
  const buckets = range === "today" ? Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`)
    : range === "7d" ? ["Wed", "Thu", "Fri", "Sat", "Sun", "Mon", "Tue"]
    : range === "30d" ? Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`) : ["Dec 7", "Dec 8"];
  const current = scope.kind === "session" && scope.sessionPath === "/history/current.jsonl";
  const sibling = scope.kind === "session" && scope.sessionPath === "/history/sibling.jsonl";
  const chat = scope.kind === "project" && scope.project === "/repo/chat";
  const server = scope.kind === "project" && scope.project === "/repo/server";
  const includeCurrent = current || chat || scope.kind === "all";
  const includeSibling = (sibling || chat || scope.kind === "all") && range !== "today";
  const includeChild = chat || scope.kind === "all";
  const includeOther = server || scope.kind === "all";
  const human = buckets.map(() => 0);
  const assistant = buckets.map(() => 0);
  const toolCalls = buckets.map(() => 0);
  const agentMs = buckets.map(() => 0);
  const toolMs = buckets.map(() => 0);
  let missingAgent = 0;
  let missingTool = 0;
  const names = ["read", "bash", "codemode", "edit"];
  const colors = ["#8b9baf", "#7bbda4", "#bc9acb", "#d9a16d"];
  const tools = names.map((label, i) => ({ key: label, label, color: colors[i]!, calls: buckets.map(() => 0), failed: buckets.map(() => 0) }));
  const projects = ["chat", "server"].map((label, i) => ({ key: `/repo/${label}`, label, color: colors[i]!, calls: buckets.map(() => 0), failed: buckets.map(() => 0) }));
  const ten = range === "today" ? 10 : buckets.length - 1;
  const eleven = range === "today" ? 11 : ten;
  const yesterday = buckets.length - 2;
  function record(bucket: number, project: number, h: number, a: number, calls: number[], failed: number[], timing: number[] = [0, 0], untimed: number[] = [0, 0]) {
    human[bucket]! += h;
    assistant[bucket]! += a;
    agentMs[bucket]! += timing[0]!;
    toolMs[bucket]! += timing[1]!;
    missingAgent += untimed[0]!;
    missingTool += untimed[1]!;
    toolCalls[bucket]! += calls.reduce((sum, n) => sum + n, 0);
    tools.forEach((tool, i) => {
      tool.calls[bucket]! += calls[i]!;
      tool.failed[bucket]! += failed[i]!;
      projects[project]!.calls[bucket]! += calls[i]!;
      projects[project]!.failed[bucket]! += failed[i]!;
    });
  }
  const complete: Record<DurationFixture, { current: [number[], number[]][]; single: [number[], number[]] }> = {
    long: { current: [[[5_400_000, 3_600_000], [0, 0]], [[3_600_000, 900_000], [0, 0]]], single: [[4000, 400], [0, 0]] },
    complete: { current: [[[3000, 600], [0, 0]], [[3000, 0], [0, 0]]], single: [[4000, 400], [0, 0]] },
    // Current session only: two assistants and two tool calls carried no duration.
    mixed: { current: [[[1000, 200], [1, 1]], [[0, 0], [1, 1]]], single: [[0, 0], [1, 1]] },
    unknown: { current: [[[0, 0], [2, 3]], [[0, 0], [1, 1]]], single: [[0, 0], [1, 1]] },
  };
  const timing = duration ? complete[duration] : null;
  if (includeCurrent) {
    const [first, second] = timing?.current ?? [[[0, 0], [0, 0]], [[0, 0], [0, 0]]];
    record(ten, 0, 1, 2, [1, 1, 1, 0], [0, 1, 0, 0], first![0], first![1]);
    record(eleven, 0, 1, 1, [0, 0, 0, 1], [0, 0, 0, 0], second![0], second![1]);
    if (appended) record(eleven, 0, 0, 1, [1, 0, 0, 0], [0, 0, 0, 0]);
  }
  if (includeSibling) record(yesterday, 0, 1, 1, [1, 0, 0, 0], [0, 0, 0, 0], timing?.single[0], timing?.single[1]);
  if (includeChild) record(ten, 0, 1, 1, [1, 0, 0, 0], [0, 0, 0, 0], timing?.single[0], timing?.single[1]);
  if (includeOther) record(ten, 1, 1, 1, [0, 1, 0, 0], [0, 0, 0, 0], timing?.single[0], timing?.single[1]);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  return {
    buckets, tools, projects,
    totals: { human: sum(human), assistant: sum(assistant), toolCalls: sum(toolCalls), failed: tools.reduce((total, tool) => total + sum(tool.failed), 0) },
    messages: { human, assistant, toolCalls },
    durations: { agent: agentMs, tool: toolMs, missingAgent, missingTool },
    context: contextFixture(scope, buckets, ten, includeCurrent),
    availableProjects: [{ key: "/repo/chat", label: "chat" }, { key: "/repo/server", label: "server" }],
    sessionCount: current || sibling ? 1 : 5, generatedAt: new Date(2026, 11, 8, 18).getTime(),
  };
}

function contextFixture(scope: ActivityScope, buckets: string[], sampleBucket: number, hasSamples: boolean): ActivityContext {
  if (scope.kind === "session") return { kind: "session", calls: hasSamples ? [12_000, 48_000, 21_000] : [], peak: hasSamples ? 48_000 : null, cost: hasSamples ? 1.24 : null };
  const all = scope.kind === "all";
  const groups = all ? ["chat", "server", "docs", "billing", "api", "Other"] : [];
  return {
    kind: "distribution", sampled: hasSamples ? all ? 12 : 4 : 0,
    median: hasSamples ? 32_000 : null, p90: hasSamples ? 65_000 : null, medianCost: hasSamples ? .64 : null, groups,
    bands: [
      { label: "<16k", count: 0, medianCost: null, counts: groups.map(() => 0) },
      { label: "16–32k", count: hasSamples ? all ? 7 : 3 : 0, medianCost: hasSamples ? .38 : null, counts: all ? [3, 1, 1, 1, 0, 1] : [] },
      { label: "32–64k", count: hasSamples ? all ? 5 : 1 : 0, medianCost: hasSamples ? .91 : null, counts: all ? [1, 1, 1, 0, 1, 1] : [] },
    ],
    trend: buckets.map((_, i) => hasSamples && i === sampleBucket ? { count: all ? 12 : 4, mean: 38_000 } : { count: 0, mean: null }),
  };
}
