// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, test, vi } from "vitest";
import { UsagePanelDriver } from "./support/usage-panel-driver.js";

vi.mock("../../hooks/use-usage.js", () => ({ useUsage: vi.fn() }));

let usage: UsagePanelDriver;
beforeEach(() => {
  usage = new UsagePanelDriver();
  usage.open();
});
afterEach(cleanup);

test.each(["Today", "7d", "30d", "All"])("%s shows smooth areas and reuses the bottom breakdown while hovering", (range) => {
  usage.chooseDimension("Model");
  usage.chooseRange(range);
  usage.shouldShowAreasOnly();
  usage.shouldShowHeading("Total breakdown");

  const latest = usage.latestBucket();
  usage.hoverBucket(range === "Today" ? 11 : latest);

  usage.shouldShowRow("alpha", range === "Today" ? "200" : "300", range === "Today" ? 2 : 3);
  usage.shouldShowReadout(range === "Today" ? "500" : "600");
  usage.leaveChart();

  usage.shouldShowHeading("Total breakdown");
  usage.shouldShowRow("alpha", range === "Today" ? "300" : "700", range === "Today" ? 3 : 7);
});

test("supports hourly keyboard inspection without pinning a clicked day", () => {
  usage.chooseDimension("Model");
  usage.chooseRange("Today");
  usage.focusBucket(10);
  usage.shouldShowRow("alpha", "100", 1);
  usage.blurBucket(10);

  usage.shouldShowHeading("Total breakdown");
  usage.clickBucket(10);
  usage.leaveChart();
  usage.shouldShowRow("alpha", "300", 3);
});

test("changes the readout metric without changing breakdown token and cost figures", () => {
  usage.chooseDimension("Model");
  usage.chooseRange("Today");
  usage.chooseMetric("Cost");
  usage.hoverBucket(10);

  usage.shouldShowReadout("$1.00");
  usage.shouldShowRow("alpha", "100", 1);
});

test("labels all seven weekdays and resets inspection when changing ranges", () => {
  usage.chooseDimension("Model");
  usage.chooseRange("7d");
  usage.shouldShowWeekdays();
  usage.hoverBucket(6);
  usage.chooseRange("Today");

  usage.shouldShowHeading("Total breakdown");
  usage.shouldShowRow("alpha", "300", 3);
});

test("opens with Project selected and shows the project breakdown", () => {
  usage.shouldSelectRange("Project");
  usage.shouldShowRow("project", "1.0k", 10);
});

test("opens on the approved seven-day range", () => {
  usage.shouldSelectRange("7d");
  usage.shouldShowWeekdays();
});

test("keeps the diagnostics footer outside scrolling content", () => {
  usage.shouldKeepFooterOutsideScroll();
});
