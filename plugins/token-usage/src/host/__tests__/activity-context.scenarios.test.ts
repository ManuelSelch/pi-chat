import { afterEach, beforeEach, test } from "vitest";
import { ActivityHostDriver } from "./support/activity-host-driver.js";

let activity: ActivityHostDriver;
beforeEach(() => { activity = new ActivityHostDriver(); });
afterEach(async () => { await activity.dispose(); });

test("current session reads recorded inputs including cache, not outputs or unknown samples", async () => {
  await activity.givenContextHistory();

  await activity.request("current");

  activity.shouldHaveContext({ kind: "session", calls: [20_000, 40_000, 10_000], peak: 40_000, cost: 4 });

  await activity.request("fork", "today");

  activity.shouldHaveContext({ kind: "session", calls: [40_000, 10_000], peak: 40_000, cost: 3 });
});

test("rollups take one peak per sampled session and plot it in the period where it happened", async () => {
  await activity.givenContextHistory();

  await activity.request("all");

  activity.shouldHaveContext({ kind: "distribution", sampled: 4, median: 32_000, p90: 80_000, medianCost: 4 });
  activity.shouldHaveContextPeriod("Mon", { count: 1, mean: 8_000 });
  activity.shouldHaveContextPeriod("Tue", { count: 3, mean: 48_000 });
  activity.shouldHaveContextPeriod("Sun", { count: 0, mean: null });

  await activity.request("chat", "today");

  activity.shouldHaveContext({ sampled: 2, median: 32_000, medianCost: 3 });
  activity.shouldHaveContextPeriod("10:00", { count: 2, mean: 32_000 });
  activity.shouldHaveContextPeriod("11:00", { count: 0, mean: null });
});

test("refresh rereads a new peak and cached scans retain it", async () => {
  await activity.givenContextHistory();
  await activity.request("current");
  await activity.appendMeasuredInput();

  await activity.refresh("current");

  activity.shouldHaveContext({ calls: [20_000, 40_000, 10_000, 90_000], peak: 90_000, cost: 7 });

  await activity.request("current");

  activity.shouldHaveContext({ calls: [20_000, 40_000, 10_000, 90_000], peak: 90_000, cost: 7 });
});
