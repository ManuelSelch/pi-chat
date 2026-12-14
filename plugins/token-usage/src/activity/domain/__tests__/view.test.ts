import { describe, expect, it } from "vitest";
import { activityDuration, activityRateSeries, activitySeries, activityTiming, seriesTotal } from "../view.js";
import { activityPanelFixture } from "../../../web/components/__tests__/support/activity-panel-fixture.js";

describe("activity view preparation", () => {
  it("keeps all message series separate and preserves exact counts", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    const series = activitySeries(snapshot, "messages", "tool");

    expect(series.map(entry => [entry.label, seriesTotal(entry.values)])).toEqual([
      ["Human messages", 5], ["Assistant messages", 6], ["Tool calls", 7],
    ]);
  });

  it("keeps zero-failure tools and uses their stable colours", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    const calls = activitySeries(snapshot, "tools", "tool");
    const rates = activityRateSeries(snapshot, "tool");

    expect(rates.find(entry => entry.key === "read")?.values).toEqual([null, null, null, null, null, 0, 0]);
    expect(rates.find(entry => entry.key === "bash")).toMatchObject({
      color: calls.find(entry => entry.key === "bash")!.color,
      total: { calls: 2, failed: 1 }, totalRate: 50,
    });
  });

  it("reports recorded model and tool durations separately with explicit missing coverage", () => {
    const snapshot = activityPanelFixture({ kind: "session", sessionPath: "/history/current.jsonl" }, "today", false, "mixed");

    const series = activitySeries(snapshot, "duration", "tool");

    expect(series.map(entry => [entry.label, seriesTotal(entry.values)])).toEqual([
      ["Agent (model)", 1000], ["Tool execution", 200],
    ]);
    expect(activityTiming(snapshot)).toMatchObject({ agentAvailable: true, toolAvailable: true, unavailable: false, partial: true });
  });

  it("treats untimed history as unavailable and formats durations for humans", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d", false, "unknown");

    expect(activityTiming(snapshot)).toMatchObject({ unavailable: true, agentAvailable: false, toolAvailable: false });
    expect([0, 200, 1400, 6000, 90_000].map(activityDuration)).toEqual(["0ms", "200ms", "1.4s", "6s", "1m 30s"]);
  });

  it.each([
    [200, "200ms"],
    [1400, "1.4s"],
    [90_000, "1m 30s"],
    [3_599_000, "59m 59s"],
    [3_600_000, "1h 0m"],
    [4_500_000, "1h 15m"],
    [9_000_000, "2h 30m"],
  ])("formats recorded duration %i ms as %s", (milliseconds, formatted) => {
    expect(activityDuration(milliseconds)).toBe(formatted);
  });

  it("folds a large tail without losing counts or changing chart/breakdown membership", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    snapshot.tools = Array.from({ length: 10 }, (_, i) => ({
      key: String(i), label: String(i), color: "#123456",
      calls: snapshot.buckets.map(() => i + 1), failed: snapshot.buckets.map(() => 0),
    }));

    snapshot.tools[0]!.failed[0] = 1;

    const series = activitySeries(snapshot, "tools", "tool");
    const rates = activityRateSeries(snapshot, "tool");

    expect(series).toHaveLength(5);
    expect(series.at(-1)?.label).toBe("Other (6)");
    expect(series.reduce((sum, entry) => sum + seriesTotal(entry.values), 0)).toBe(55 * 7);
    expect(rates.map(entry => entry.key)).toEqual(series.map(entry => entry.key));
    expect(rates.at(-1)?.values[0]).toBeCloseTo(100 / 21);
    expect(rates.at(-1)?.totalRate).toBeCloseTo(100 / (21 * 7));
  });
});
