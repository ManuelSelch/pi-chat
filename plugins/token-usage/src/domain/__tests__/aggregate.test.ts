import { afterEach, describe, expect, it, vi } from "vitest";
import { aggregateUsage, usagePoints, type UsagePoint, type UsageMeta } from "../aggregate.js";
import type { StatsIndex } from "../../vendor/pi-stats/types.js";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const META: UsageMeta = { sessionCount: 1, mainSessionCount: 1, subagentSessionCount: 0 };

function point(overrides: Partial<UsagePoint> = {}): UsagePoint {
  return {
    timestamp: NOW - 3_600_000,
    provider: "openai-codex",
    model: "openai-codex/gpt-6.1-sol",
    cwd: "/work/a",
    usage: { input: 100, output: 10, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 1, calls: 1 },
    ...overrides,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("aggregateUsage", () => {
  it.each([
    ["/repo/name/\\\\/", "name"],
    ["C:\\\\repo\\\\name\\\\", "name"],
    ["/repo/ name \t/", " name \t"],
    ["/repo/manuelselch///", "Quick Chats"],
    ["/\\\\/", "unknown"],
    ["", "unknown"],
    ["/repo/name" + "/".repeat(100_000), "name"],
    ["/".repeat(100_000) + "name", "name"],
  ])("preserves the project label for case %#", (cwd, label) => {
    const snapshot = aggregateUsage([point({ cwd })], META, NOW);
    expect(snapshot.ranges.today.series.project[0]?.label).toBe(label);
  });
  it.each([
    ["2026-06-01T12:00:00+02:00", "2026-12-07T12:00:00+01:00"],
    ["2026-01-01T12:00:00+01:00", "2026-08-01T12:00:00+02:00"],
    ["2026-10-24T00:00:00+02:00", "2026-10-26T12:00:00+01:00"],
    ["2026-03-28T00:00:00+01:00", "2026-03-30T12:00:00+02:00"],
    ["2022-01-01T12:00:00+01:00", "2026-12-07T12:00:00+01:00"],
  ])("keeps all usage across daylight-saving changes from %s to %s", (earliest, latest) => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const now = Date.parse(latest);
    const points = [
      point({ timestamp: Date.parse(earliest) }),
      point({ timestamp: now - 3_600_000 }),
      point({ timestamp: now }),
    ];

    const snapshot = aggregateUsage(points, META, now);

    expect(snapshot.ranges.all.totals.calls).toBe(3);
    expect(snapshot.ranges.all.totals.input).toBe(300);
    expect(snapshot.ranges.all.totals.cost).toBe(3);
    expect(snapshot.ranges.all.totals.calls).toBeGreaterThanOrEqual(snapshot.ranges["30d"].totals.calls);
    for (const dimension of ["model", "provider", "project"] as const) {
      expect(snapshot.ranges.all.series[dimension].flatMap((series) => series.tokens).reduce((sum, value) => sum + value, 0)).toBe(330);
    }
  });

  it.each([
    ["2026-03-29T12:00:00+02:00", 12],
    ["2026-10-25T12:00:00+01:00", 12],
    ["2026-10-25T23:30:00+01:00", 23],
  ])("labels local hours correctly on DST days at %s", (timestamp, hour) => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const now = Date.parse(timestamp);

    const today = aggregateUsage([point({ timestamp: now })], META, now).ranges.today;

    expect(today.buckets[hour]).toBe(`${hour}:00`);
    expect(today.series.model[0]?.tokens[hour]).toBe(110);
    expect(today.totals.calls).toBe(1);
  });

  it("combines repeated local hours without losing usage", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const points = [
      point({ timestamp: Date.parse("2026-10-25T02:30:00+02:00") }),
      point({ timestamp: Date.parse("2026-10-25T02:30:00+01:00") }),
    ];

    const today = aggregateUsage(points, META, Date.parse("2026-10-25T12:00:00+01:00")).ranges.today;

    expect(today.series.model[0]?.tokens[2]).toBe(220);
    expect(today.totals.calls).toBe(2);
  });

  it("buckets today's points by hour", () => {
    const snapshot = aggregateUsage([point()], META, NOW);

    expect(snapshot.ranges.today.buckets).toHaveLength(24);
    expect(snapshot.ranges.today.totals.calls).toBe(1);
    expect(snapshot.ranges["7d"].totals.calls).toBe(1);
    expect(snapshot.meta).toMatchObject({ sessionCount: 1, currentStreak: 1 });
  });

  it("ignores points older than the range window", () => {
    const snapshot = aggregateUsage([point({ timestamp: NOW - 40 * 86_400_000 })], META, NOW);

    expect(snapshot.ranges["30d"].totals.calls).toBe(0);
    expect(snapshot.ranges.all.totals.calls).toBe(1);
  });

  it("exposes model, provider and project dimensions", () => {
    const snapshot = aggregateUsage([
      point(),
      point({ provider: "openrouter", model: "moonshotai/kimi-k3", cwd: "/work/b" }),
    ], META, NOW);
    const view = snapshot.ranges["30d"];

    expect(view.series.provider.map((series) => series.key).sort()).toEqual(["openai-codex", "openrouter"]);
    expect(view.series.project.map((series) => series.key).sort()).toEqual(["/work/a", "/work/b"]);
    expect(view.seriesTotal.project).toBe(2);
  });

  it.each(["today", "7d", "30d", "all"] as const)("labels manuelselch Quick Chats in %s without changing identity or totals", (range) => {
    const snapshot = aggregateUsage([
      point({ cwd: "/Users/manuelselch" }),
      point({ cwd: "/work/pi-chat" }),
    ], META, NOW);

    const view = snapshot.ranges[range];

    expect(view.series.project).toMatchObject([
      { key: "/Users/manuelselch", label: "Quick Chats" },
      { key: "/work/pi-chat", label: "pi-chat" },
    ]);
    expect(view.seriesTotal.project).toBe(2);
    expect(view.totals.calls).toBe(2);
    expect(view.totals.input).toBe(200);
    expect(view.totals.cost).toBe(2);
  });

  it("folds unattributed summary usage into Other", () => {
    const snapshot = aggregateUsage([point(), point({ model: "Tools/summaries", provider: "" })], META, NOW);
    const view = snapshot.ranges["30d"];

    expect(view.seriesTotal.model).toBe(1);
    expect(view.series.model.map((series) => series.key)).toEqual(["openai-codex/gpt-6.1-sol", "__other__"]);
  });

  it("aggregates a long tail into one Other series", () => {
    const points = Array.from({ length: 20 }, (_, index) => point({ cwd: `/work/p${index}`, model: `m${index}`, provider: "p" }));

    const snapshot = aggregateUsage(points, META, NOW);
    const project = snapshot.ranges.all.series.project;

    expect(snapshot.ranges.all.seriesTotal.project).toBe(20);
    expect(project).toHaveLength(12);
    expect(project.some((series) => series.key === "__other__")).toBe(true);
  });
});

describe("usagePoints", () => {
  it("pairs each session record with its cwd and keeps sidecars", () => {
    const index: StatsIndex = {
      sessions: [{
        path: "/s.jsonl", sessionId: "s", cwd: "/work/a", createdAt: 0, lastActivityAt: 0, source: "main",
        usage: [{ fingerprint: "f", timestamp: NOW, model: "openai-codex/gpt", provider: "openai-codex", usage: { input: 1, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0.1, calls: 1 }, kind: "assistant" }],
        toolCalls: [], activityMessages: [], activityInvocations: [],
      }],
      usage: [{ fingerprint: "g", timestamp: NOW, model: "anthropic/claude", kind: "sidecar", usage: { input: 2, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0.2, calls: 1 } }],
      toolCalls: [],
      diagnostics: { discoveredFiles: 2, parsedFiles: 2, reusedFiles: 0, ignoredFiles: 0, unreadableFiles: 0, malformedLines: 0 },
    };

    const points = usagePoints(index);

    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ cwd: "/work/a", provider: "openai-codex" });
    expect(points[1]).toMatchObject({ cwd: "", model: "anthropic/claude" });
  });
});
