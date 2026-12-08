import { describe, expect, it } from "vitest";
import { activitySeries, seriesTotal } from "../view.js";
import { activityPanelFixture } from "../../../web/components/__tests__/support/activity-panel-fixture.js";

describe("activity view preparation", () => {
  it("keeps all message series separate and preserves exact counts", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    const series = activitySeries(snapshot, "messages", "tool", "calls");

    expect(series.map(entry => [entry.label, seriesTotal(entry.values)])).toEqual([
      ["Human messages", 5], ["Assistant messages", 6], ["Tool calls", 7],
    ]);
  });

  it("keeps zero-failure tools and uses their stable colours", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    const calls = activitySeries(snapshot, "tools", "tool", "calls");
    const failed = activitySeries(snapshot, "tools", "tool", "failed");

    expect(failed.find(entry => entry.key === "read")?.values.every(value => value === 0)).toBe(true);
    expect(failed.find(entry => entry.key === "bash")?.color).toBe(calls.find(entry => entry.key === "bash")?.color);
    expect(seriesTotal(failed.find(entry => entry.key === "bash")!.values)).toBe(1);
  });

  it("folds a large tail without losing counts or changing chart/breakdown membership", () => {
    const snapshot = activityPanelFixture({ kind: "all" }, "7d");
    snapshot.tools = Array.from({ length: 10 }, (_, i) => ({
      key: String(i), label: String(i), color: "#123456",
      calls: snapshot.buckets.map(() => i + 1), failed: snapshot.buckets.map(() => 0),
    }));

    const series = activitySeries(snapshot, "tools", "tool", "calls");

    expect(series).toHaveLength(5);
    expect(series.at(-1)?.label).toBe("Other (6)");
    expect(series.reduce((sum, entry) => sum + seriesTotal(entry.values), 0)).toBe(55 * 7);
  });
});
