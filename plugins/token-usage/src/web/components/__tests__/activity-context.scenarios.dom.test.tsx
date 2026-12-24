// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, test } from "vitest";
import { UsagePanelDriver } from "./support/usage-panel-driver.js";

let reports: UsagePanelDriver;
beforeEach(() => { reports = new UsagePanelDriver(); });
afterEach(cleanup);

test("all projects has five colors and Other, and choosing a band shows its median cost", async () => {
  await reports.openActivity();

  reports.chooseReport("Context");

  reports.shouldShowContextMetric("Median peak", "32.0k");
  reports.shouldShowProjectLegend(["chat", "server", "docs", "billing", "api", "Other"]);
  reports.shouldShowContextCost("$0.64");

  reports.selectContextBand("16–32k");

  reports.shouldShowContextCost("$0.38");
  reports.shouldShowProjectLegend(["chat", "server", "docs", "billing", "api", "Other"]);

  reports.selectContextBand("16–32k");
  reports.shouldShowContextCost("$0.64");

  await reports.chooseScope("chat");
  reports.shouldShowProjectLegend([]);
});

test("trend supports keyboard inspection with actual sample counts and gap labels", async () => {
  await reports.openActivity();

  reports.chooseReport("Context");
  reports.selectContextBand("16–32k");

  reports.inspectContextPoint("Average session peak over time", "Tue: 38.0k tokens, 12 sessions", "Tue: 38.0k tokens across 12 sessions");
  reports.inspectContextPoint("Average session peak over time", "Mon: No sampled sessions", "Mon: No sampled sessions");
});

test("current session shows call-by-call context, while sessions without samples get a distinct empty state", async () => {
  await reports.openActivity();

  await reports.chooseScope("Current session");
  reports.chooseReport("Context");

  reports.shouldShowContextMetric("Peak input", "48.0k");
  reports.shouldShowContextMetric("Latest input", "21.0k");
  reports.shouldShowContextMetric("Recorded cost", "$1.24");
  reports.inspectContextPoint("Context by model call", "Call 2: 48.0k tokens", "Call 2: 48.0k tokens");

  await reports.chooseScope("server");
  reports.shouldHaveNoContextSamples();
});
