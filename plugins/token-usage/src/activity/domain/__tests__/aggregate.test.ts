import { describe, expect, test } from "vitest";
import { aggregateActivity } from "../aggregate.js";
import { activitySnapshotSchema } from "../../contract.js";
import { makeIndex, parseSessionText } from "../../../vendor/pi-stats/stats.js";

const now = new Date(2026, 11, 8, 18).getTime();
const time = new Date(2026, 11, 8, 10).getTime();
function session(id: string, entries: unknown[], cwd = "/repo/chat") {
  return parseSessionText(`/${id}.jsonl`, [{ type: "session", id, cwd, timestamp: time }, ...entries].map(x => JSON.stringify(x)).join("\n")).session!;
}
const message = (id: string, role: string, content: unknown = [], timestamp = time, extra = {}) => ({ type: "message", id, timestamp, message: { role, content, timestamp, ...extra } });
const call = (id: string, name = "read") => ({ type: "toolCall", id, name, arguments: { secret: "not on wire" } });
const result = (id: string, isError = false, timestamp = time) => message(`result-${id}`, "toolResult", "private output", timestamp, { toolCallId: id, toolName: "functions.read", isError });
function index(sessions: ReturnType<typeof session>[]) {
  return makeIndex(sessions, { discoveredFiles: sessions.length, parsedFiles: sessions.length, reusedFiles: 0, ignoredFiles: 0, unreadableFiles: 0, malformedLines: 0 });
}
const report = (sessions: ReturnType<typeof session>[]) => aggregateActivity(index(sessions), new Map(), { kind: "all" }, "today", now);

describe("recorded activity edges", () => {
  test.each([
    ["/repo/name/\\\\/", "name"],
    ["C:\\\\repo\\\\name\\\\", "name"],
    ["/repo/ name \t/", " name \t"],
    ["/repo/manuelselch///", "Quick Chats"],
    ["/\\\\/", "/\\\\/"],
    ["", "unknown"],
    ["/repo/name" + "/".repeat(100_000), "name"],
    ["/".repeat(100_000) + "name", "name"],
  ])("preserves the project label for case %#", (cwd, label) => {
    const value = report([session("s", [], cwd)]);
    expect(value.availableProjects).toEqual([{ key: cwd, label }]);
  });

  test("keeps available projects in UTF-16 code-unit order, not locale order", () => {
    const keys = ["/repo/ä", "/repo/a", "/repo/Z", "/repo/10", "/repo/2"];
    const value = report(keys.map((key, i) => session(String(i), [], key)));
    expect(value.availableProjects.map(project => project.key)).toEqual(["/repo/10", "/repo/2", "/repo/Z", "/repo/a", "/repo/ä"]);
  });
  test("pending requests and usage-free messages count; duplicate and orphan results count once", () => {
    const value = report([session("s", [
      message("u", "user", "private prompt"),
      message("a", "assistant", [call("pending"), call("completed")]),
      result("completed", false, time + 3_600_000), result("completed", true, time + 3_600_000),
      result("orphan", true), result("orphan", true),
      message("u", "user", "private prompt"),
    ])]);
    expect(value.totals).toEqual({ human: 1, assistant: 1, toolCalls: 3, failed: 2 });
    expect(value.messages.toolCalls[10]).toBe(3);
    expect(value.messages.toolCalls[11]).toBe(0);
    expect(value.tools[0]?.key).toBe("read");
    expect(activitySnapshotSchema.parse(value)).toEqual(value);
    expect(JSON.stringify(value)).not.toMatch(/private|arguments|not on wire/);
  });

  test("orphan results without provider ids deduplicate copied entry ids across forks", () => {
    const entries = [message("orphan-entry", "toolResult", [], time, { toolName: "read", isError: true })];
    expect(report([session("a", entries), session("b", entries)]).totals).toEqual({ human: 0, assistant: 0, toolCalls: 1, failed: 1 });
  });

  test("scope precedes pairing and deduplication, and unknown sessions are empty", () => {
    const a = session("a", [message("u", "user"), message("a", "assistant", [call("tool")])]);
    const b = session("b", [result("tool", true)]);
    const all = index([a, b]);
    expect(aggregateActivity(all, new Map(), { kind: "session", sessionPath: "/a.jsonl" }, "7d", now).totals.failed).toBe(0);
    expect(aggregateActivity(all, new Map(), { kind: "session", sessionPath: "/missing.jsonl" }, "all", now).totals).toEqual({ human: 0, assistant: 0, toolCalls: 0, failed: 0 });
    expect(report([a, b]).totals).toEqual({ human: 1, assistant: 1, toolCalls: 1, failed: 1 });
  });

  test("DST repeated hours combine and spring-forward slots remain empty", () => {
    const original = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      for (const [dates, localNow, hour, count] of [
        [["2026-11-01T01:30:00-04:00", "2026-11-01T01:30:00-05:00"], "2026-11-01T18:00:00-05:00", 1, 2],
        [["2026-03-08T01:30:00-05:00", "2026-03-08T03:30:00-04:00"], "2026-03-08T18:00:00-04:00", 2, 0],
      ] as const) {
        const history = session("dst", dates.map((date, i) => message(`u${i}`, "user", [], Date.parse(date))));
        const value = aggregateActivity(index([history]), new Map(), { kind: "all" }, "today", Date.parse(localNow));
        expect(value.buckets).toHaveLength(24);
        expect(value.totals.human).toBe(2);
        expect(value.messages.human[hour]).toBe(count);
        const days = aggregateActivity(index([history]), new Map(), { kind: "all" }, "7d", Date.parse(localNow));
        expect(days.messages.human[6]).toBe(2);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  test("a session without measured context has no peak", () => {
    const history = index([session("s", [message("a", "assistant")])]);

    const context = aggregateActivity(history, new Map(), { kind: "session", sessionPath: "/s.jsonl" }, "today", now).context;

    expect(context).toEqual({ kind: "session", calls: [], peak: null, cost: null });
  });

  test("ranks five context projects by sampled sessions and retains the tail in Other", () => {
    const sessions = Array.from({ length: 7 }, (_, project) => Array.from({ length: 7 - project }, (_, i) =>
      session(`s${project}-${i}`, [message(`a${project}-${i}`, "assistant", [], time, {
        usage: { input: project === 6 ? 128_000 : 16_000, cost: { total: i } },
      })], `/repo/project-${project}`))).flat();

    const context = report(sessions).context;

    expect(context).toMatchObject({
      kind: "distribution", sampled: 28, groups: ["project-0", "project-1", "project-2", "project-3", "project-4", "Other"],
      bands: [
        { label: "<16k", count: 0, counts: [0, 0, 0, 0, 0, 0], medianCost: null },
        { label: "16–32k", count: 27, counts: [7, 6, 5, 4, 3, 2] },
        { label: "32–64k", count: 0 },
        { label: "64–128k", count: 0 },
        { label: "128k+", count: 1, counts: [0, 0, 0, 0, 0, 1], medianCost: 0 },
      ],
    });
  });

  test("a fork contributes its new measured calls in aggregate scope and sees copies in session scope", () => {
    const sample = (id: string, input: number, when = time) => message(id, "assistant", [], when, { usage: { input } });
    const copied = sample("copy", 50_000);
    const original = session("original", [copied]);
    const fork = session("fork", [copied, sample("new", 10_000, time + 3_600_000)]);
    fork.createdAt += 3_600_000;

    const rollup = report([fork, original]).context;
    const scoped = aggregateActivity(index([original, fork]), new Map(), { kind: "session", sessionPath: "/fork.jsonl" }, "today", now).context;

    expect(rollup).toMatchObject({ kind: "distribution", sampled: 2, median: 30_000, medianCost: null });
    expect(scoped).toMatchObject({ kind: "session", calls: [50_000, 10_000], peak: 50_000, cost: null });
  });

  test("colors depend on identity, not rank or range", () => {
    const a = session("a", [message("a", "assistant", [call("r")])]);
    const b = session("b", [message("b", "assistant", [call("b", "bash")])], "/repo/server");
    const first = report([a]); const second = report([b, a]);
    expect(second.tools.find(row => row.key === "read")?.color).toBe(first.tools[0]?.color);
    expect(second.projects.find(row => row.key === "/repo/chat")?.color).toBe(first.projects[0]?.color);
  });
});
