import { afterEach, beforeEach, test } from "vitest";
import { ActivityHostDriver } from "./support/activity-host-driver.js";

let activity: ActivityHostDriver;
beforeEach(() => { activity = new ActivityHostDriver(); });
afterEach(async () => { await activity.dispose(); });

test("current session counts messages and tool invocations without counting tool results twice", async () => {
  await activity.givenHistory();

  await activity.request("current");

  activity.shouldHaveTotals({ human: 2, assistant: 3, toolCalls: 4, failed: 1 });
  activity.shouldHaveTools({
    read: { calls: 1, failed: 0 }, bash: { calls: 1, failed: 1 },
    codemode: { calls: 1, failed: 0 }, edit: { calls: 1, failed: 0 },
  });
});

test("project and all-project reports merge worktrees and deduplicate fork copies", async () => {
  await activity.givenHistory();

  await activity.request("all");

  activity.shouldHaveTotals({ human: 5, assistant: 6, toolCalls: 7, failed: 1 });
  activity.shouldHaveProjects({
    chat: { human: 4, assistant: 5, toolCalls: 6, failed: 1 },
    server: { human: 1, assistant: 1, toolCalls: 1, failed: 0 },
  });

  await activity.request("chat");

  activity.shouldHaveTotals({ human: 4, assistant: 5, toolCalls: 6, failed: 1 });
});

test("a fork's own report retains its history without including siblings or subagents", async () => {
  await activity.givenHistory();

  await activity.request("fork");

  activity.shouldHaveTotals({ human: 2, assistant: 3, toolCalls: 4, failed: 1 });
});

test("time filters and hourly buckets preserve actual message and invocation counts", async () => {
  await activity.givenHistory();

  await activity.request("all", "today");

  activity.shouldHaveTotals({ human: 4, assistant: 5, toolCalls: 6, failed: 1 });
  activity.shouldHaveBucket("10:00", { human: 3, assistant: 4, toolCalls: 5, failed: 1 });
  activity.shouldHaveBucket("11:00", { human: 1, assistant: 1, toolCalls: 1, failed: 0 });

  await activity.request("all", "7d");

  activity.shouldHaveTotals({ human: 5, assistant: 6, toolCalls: 7, failed: 1 });
});

test("refresh reads newly recorded tools and a failed scan can be retried", async () => {
  await activity.givenHistory();
  await activity.request("current");
  await activity.appendCompletedToolToCurrent("read");

  await activity.refresh("current");

  activity.shouldHaveTotals({ human: 2, assistant: 4, toolCalls: 5, failed: 1 });
  await activity.failNextScan();

  await activity.refresh("current");

  activity.shouldReportScanFailure();

  await activity.refresh("current");

  activity.shouldHaveTotals({ human: 2, assistant: 4, toolCalls: 5, failed: 1 });
});
