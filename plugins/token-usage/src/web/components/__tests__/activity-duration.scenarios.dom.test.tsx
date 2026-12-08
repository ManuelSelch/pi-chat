// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, test } from "vitest";
import { UsagePanelDriver } from "./support/usage-panel-driver.js";

// Transport fixtures only; exercises the real Activity panel and interactions.
// Complete UI fixture has no pending tools: current = 6s model / 600ms tool;
// current hourly values = 3s/600ms and 3s/0ms. Under Today the chat project
// adds only the same-day child (10s / 1s); the previous-day sibling is excluded.
let reports: UsagePanelDriver;
beforeEach(() => { reports = new UsagePanelDriver(); });
afterEach(cleanup);

test("Duration preserves filters and shows recorded totals with bucket inspection", async () => {
  reports.givenDurationActivity("complete");
  await reports.openActivity();
  await reports.chooseScope("Current session");
  await reports.chooseRange("Today");

  reports.chooseReport("Duration");

  reports.shouldSelectRange("Today");
  await reports.shouldShowDurationTotals("6s", "600ms");
  await reports.shouldShowActivitySeries(["Agent (model)", "Tool execution"]);

  reports.hoverBucket(10);
  await reports.shouldShowActivityRow("Agent (model)", "3s");
  await reports.shouldShowActivityRow("Tool execution", "600ms");

  reports.leaveChart();
  await reports.shouldShowActivityRow("Agent (model)", "6s");

  reports.focusBucket(11);
  await reports.shouldShowActivityRow("Tool execution", "0ms");
  reports.blurBucket(11);

  await reports.chooseScope("chat");
  await reports.shouldShowDurationTotals("10s", "1s");

  reports.chooseReport("Messages");
  await reports.shouldShowActivityTotals({ human: 3, assistant: 4, toolCalls: 5 });
});

test("legacy duration is unavailable rather than displayed as zero and counts remain usable", async () => {
  reports.givenDurationActivity("unknown");
  await reports.openActivity();

  reports.chooseReport("Duration");

  await reports.shouldShowDurationTotals("—", "—");
  await reports.shouldShowTimingUnavailable();

  reports.chooseReport("Tools");
  await reports.shouldShowActivityTotals({ toolCalls: 7, failed: 1 });
});

test("partial timing shows known totals and manual refresh recovers without changing the report", async () => {
  reports.givenDurationActivity("mixed");
  await reports.openActivity();
  await reports.chooseScope("Current session");
  reports.chooseReport("Duration");

  await reports.shouldShowDurationTotals("1s", "200ms");

  reports.failNextActivityRefresh();
  reports.refreshActivity();
  await reports.shouldShowActivityState("error");

  reports.refreshActivity();
  reports.shouldSelectRange("Duration");
  await reports.shouldShowDurationTotals("1s", "200ms");
});

test("long durations use hours in totals and inspected breakdowns", async () => {
  reports.givenLongDurationActivity();
  await reports.openActivity();
  await reports.chooseScope("Current session");
  await reports.chooseRange("Today");

  reports.chooseReport("Duration");

  await reports.shouldShowDurationTotals("2h 30m", "1h 15m");
  await reports.shouldShowActivityRow("Agent (model)", "2h 30m");
  await reports.shouldShowActivityRow("Tool execution", "1h 15m");

  reports.hoverBucket(10);
  await reports.shouldShowActivityRow("Agent (model)", "1h 30m");
  await reports.shouldShowActivityRow("Tool execution", "1h 0m");
});

test("duration totals use two centered columns without changing other reports", async () => {
  reports.givenDurationActivity("complete");
  await reports.openActivity();

  reports.chooseReport("Duration");

  await reports.shouldShowDurationTotals("18s", "1.8s");
  reports.shouldBalanceDurationTotals();

  reports.chooseReport("Tools");
  await reports.shouldShowActivityTotals({ toolCalls: 7, failed: 1 });
  reports.shouldKeepStandardTotalsLayout();

  reports.chooseReport("Messages");
  await reports.shouldShowActivityTotals({ human: 5, assistant: 6, toolCalls: 7 });
  reports.shouldKeepStandardTotalsLayout();
});
