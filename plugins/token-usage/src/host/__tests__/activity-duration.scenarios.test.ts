import { afterEach, beforeEach, test } from "vitest";
import { ActivityHostDriver } from "./support/activity-host-driver.js";

// Fixtures extend the existing history: current a1/a2/a3 = 1000/2000/3000ms;
// read/bash/codemode = 100/200/300ms, edit remains pending.
// sibling, server and child each add 4000ms model and 400ms tool.
// Fork repeats current verbatim. Pending tools are missing timing, not zero.
// Mixed: current a2 absent, a3 invalid (-1); read = 0, bash = 200,
// codemode invalid (-1), plus pending edit. Unknown: all durations absent.
// Overlap: parallel read/bash each 100ms; codemode 300ms with a nested
// child of 250ms. Only top-level durations sum to 500ms.
// Failed/aborted completed messages retain their valid recorded durations.
let activity: ActivityHostDriver;
beforeEach(() => { activity = new ActivityHostDriver(); });
afterEach(async () => { await activity.dispose(); });

test("saved model and tool durations stay separate and preserve untimed pending calls", async () => {
  await activity.givenDurationHistory("complete");

  await activity.request("current", "today");

  activity.shouldHaveDurations(6000, 600, 0, 1);
  activity.shouldHaveDurationBucket("10:00", 3000, 600);
  activity.shouldHaveDurationBucket("11:00", 3000, 0);
  activity.shouldHaveTotals({ human: 2, assistant: 3, toolCalls: 4, failed: 1 });
});

test("duration scopes deduplicate forks, merge worktrees and include persisted children only in aggregate scopes", async () => {
  await activity.givenDurationHistory("complete");

  await activity.request("all");
  activity.shouldHaveDurations(18000, 1800, 0, 1);

  await activity.request("chat");
  activity.shouldHaveDurations(14000, 1400, 0, 1);

  await activity.request("fork");
  activity.shouldHaveDurations(6000, 600, 0, 1);

  await activity.request("all", "today");
  activity.shouldHaveDurations(14000, 1400, 0, 1);
});

test("missing and invalid timings remain unknown while recorded zero is valid", async () => {
  await activity.givenDurationHistory("mixed");

  await activity.request("current");

  activity.shouldHaveDurations(1000, 200, 2, 2);
  activity.shouldHaveTotals({ human: 2, assistant: 3, toolCalls: 4, failed: 1 });
});

test("legacy history never infers execution time from message timestamp gaps", async () => {
  await activity.givenDurationHistory("unknown");

  await activity.request("current");

  activity.shouldHaveDurations(0, 0, 3, 4);
  activity.shouldHaveTotals({ human: 2, assistant: 3, toolCalls: 4, failed: 1 });
});

test("parallel executions add work durations without adding nested calls a second time", async () => {
  await activity.givenDurationHistory("overlap");

  await activity.request("current");

  activity.shouldHaveDurations(6000, 500, 0, 1);
});

test("refresh reads newly persisted durations and retains them through cached scans and scan recovery", async () => {
  await activity.givenDurationHistory("complete");
  await activity.request("current");
  await activity.appendTimedActivity(4000, 400);

  await activity.refresh("current");
  activity.shouldHaveDurations(10000, 1000, 0, 1);

  await activity.request("current");
  activity.shouldHaveDurations(10000, 1000, 0, 1);

  await activity.failNextScan();
  await activity.refresh("current");
  activity.shouldReportScanFailure();

  await activity.refresh("current");
  activity.shouldHaveDurations(10000, 1000, 0, 1);
});
