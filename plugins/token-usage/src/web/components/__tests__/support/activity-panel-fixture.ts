import type { ActivityRange, ActivityScope, ActivitySnapshot } from "../../../../activity/contract.js";

/** Controlled transport values, independent of production aggregation. */
export function activityPanelFixture(scope: ActivityScope, range: ActivityRange, appended = false): ActivitySnapshot {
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
  const names = ["read", "bash", "codemode", "edit"];
  const colors = ["#8b9baf", "#7bbda4", "#bc9acb", "#d9a16d"];
  const tools = names.map((label, i) => ({ key: label, label, color: colors[i]!, calls: buckets.map(() => 0), failed: buckets.map(() => 0) }));
  const projects = ["chat", "server"].map((label, i) => ({ key: `/repo/${label}`, label, color: colors[i]!, calls: buckets.map(() => 0), failed: buckets.map(() => 0) }));
  const ten = range === "today" ? 10 : buckets.length - 1;
  const eleven = range === "today" ? 11 : ten;
  const yesterday = buckets.length - 2;
  function record(bucket: number, project: number, h: number, a: number, calls: number[], failed: number[]) {
    human[bucket]! += h;
    assistant[bucket]! += a;
    toolCalls[bucket]! += calls.reduce((sum, n) => sum + n, 0);
    tools.forEach((tool, i) => {
      tool.calls[bucket]! += calls[i]!;
      tool.failed[bucket]! += failed[i]!;
      projects[project]!.calls[bucket]! += calls[i]!;
      projects[project]!.failed[bucket]! += failed[i]!;
    });
  }
  if (includeCurrent) {
    record(ten, 0, 1, 2, [1, 1, 1, 0], [0, 1, 0, 0]);
    record(eleven, 0, 1, 1, [0, 0, 0, 1], [0, 0, 0, 0]);
    if (appended) record(eleven, 0, 0, 1, [1, 0, 0, 0], [0, 0, 0, 0]);
  }
  if (includeSibling) record(yesterday, 0, 1, 1, [1, 0, 0, 0], [0, 0, 0, 0]);
  if (includeChild) record(ten, 0, 1, 1, [1, 0, 0, 0], [0, 0, 0, 0]);
  if (includeOther) record(ten, 1, 1, 1, [0, 1, 0, 0], [0, 0, 0, 0]);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  return {
    buckets, tools, projects,
    totals: { human: sum(human), assistant: sum(assistant), toolCalls: sum(toolCalls), failed: tools.reduce((total, tool) => total + sum(tool.failed), 0) },
    messages: { human, assistant, toolCalls },
    availableProjects: [{ key: "/repo/chat", label: "chat" }, { key: "/repo/server", label: "server" }],
    sessionCount: current || sibling ? 1 : 5, generatedAt: new Date(2026, 11, 8, 18).getTime(),
  };
}
