// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, test } from "vitest";
import { UsagePanelDriver } from "./support/usage-panel-driver.js";

// UI fixtures mirror the reviewed activity-history counts. Stub the activity
// transport only: exercise the real panel/container, state changes and chart.
// This boundary does not prove filesystem scanning or whole-shell navigation.
let reports: UsagePanelDriver;
beforeEach(() => { reports = new UsagePanelDriver(); });
afterEach(cleanup);

test("Tools opens on project calls and compares failure rates by project or tool", async () => {
  await reports.openActivity();

  reports.shouldSelectRange("7d");
  reports.shouldSelectRange("Tools");
  await reports.shouldShowActivityTotals({ toolCalls: 7, failed: 1, failureRate: "14.3%" });
  reports.shouldSelectRange("Project");
  await reports.shouldShowActivityRow("chat", "6");
  await reports.shouldShowActivityRow("server", "1");
  reports.shouldOfferDuration();

  reports.chooseMetric("Failure rate");

  await reports.shouldShowActivityRow("chat", "16.7%", "1 / 6");
  await reports.shouldShowActivityRow("server", "0.0%", "0 / 1");
  reports.shouldShowFailureRateLines();
  reports.shouldShowUnlabeledPercentageScale("20.0%");
  reports.shouldHideChartReadout();

  reports.focusBucket(5);

  await reports.shouldShowActivityRow("chat", "0.0%", "0 / 1");
  await reports.shouldShowActivityRow("server", "—", "No calls");
  reports.shouldAnnounceBucketRates(5, "Mon: chat 0.0%, server No calls");
  reports.shouldHideChartReadout();
  reports.focusBucket(6);

  await reports.shouldShowActivityRow("chat", "20.0%", "1 / 5");
  reports.blurBucket(6);

  await reports.shouldShowActivityRow("chat", "16.7%", "1 / 6");
  reports.chooseDimension("Tool");

  await reports.shouldShowActivityRow("bash", "50.0%", "1 / 2");
  await reports.shouldShowActivityRow("read", "0.0%", "0 / 3");
  reports.chooseMetric("Calls");

  await reports.shouldShowActivityRow("read", "3");
  await reports.shouldShowActivityRow("bash", "2");
  await reports.shouldShowActivityRow("codemode", "1");
  await reports.shouldShowActivityRow("edit", "1");
});

test("project rates list every project while plotting only the five busiest", async () => {
  reports.givenManyActiveProjects();
  await reports.openActivity();

  reports.chooseMetric("Failure rate");

  await reports.shouldShowActivityRow("sandbox", "100.0%", "1 / 1");
  reports.shouldShowProjectRatesInOrder(["sandbox", "chat", "docs", "billing", "api", "cli", "server"]);
  reports.shouldAnnounceBucketRates(6, "Tue: chat 20.0%, docs 0.0%, billing 0.0%, api 0.0%, cli 0.0%");
  reports.shouldMatchDistinctChartColors(["chat", "docs", "billing", "api", "cli"]);

  reports.chooseMetric("Calls");

  await reports.shouldShowActivityRow("Other (3)", "4");
});

test("current-session and project scopes isolate counts and follow the selected session", async () => {
  await reports.openActivity();

  await reports.chooseScope("Current session");

  await reports.shouldShowActivityTotals({ toolCalls: 4, failed: 1, failureRate: "25.0%" });
  reports.chooseReport("Messages");
  await reports.shouldShowActivityTotals({ human: 2, assistant: 3, toolCalls: 4 });

  reports.givenActiveSession("sibling");

  await reports.shouldShowActivityTotals({ human: 1, assistant: 1, toolCalls: 1 });

  await reports.chooseScope("chat");

  await reports.shouldShowActivityTotals({ human: 4, assistant: 5, toolCalls: 6 });

  await reports.chooseScope("All projects");

  await reports.shouldShowActivityTotals({ human: 5, assistant: 6, toolCalls: 7 });
});

test.each(["Today", "7d", "30d", "All"])("%s uses smooth areas with keyboard and hover breakdowns", async (range) => {
  await reports.openActivity();
  await reports.chooseScope("Current session");
  reports.chooseReport("Messages");

  await reports.chooseRange(range);

  await reports.shouldShowSmoothActivityChart();
  await reports.shouldShowActivitySeries(["Human messages", "Assistant messages", "Tool calls"]);
  await reports.shouldShowActivityTotals({ human: 2, assistant: 3, toolCalls: 4 });

  await reports.chooseRange("Today");
  reports.hoverBucket(10);

  await reports.shouldShowActivityRow("Human messages", "1");
  await reports.shouldShowActivityRow("Assistant messages", "2");
  await reports.shouldShowActivityRow("Tool calls", "3");

  reports.leaveChart();

  await reports.shouldShowActivityRow("Human messages", "2");
  await reports.shouldShowActivityRow("Assistant messages", "3");
  await reports.shouldShowActivityRow("Tool calls", "4");

  reports.focusBucket(11);

  await reports.shouldShowActivityRow("Human messages", "1");
  await reports.shouldShowActivityRow("Assistant messages", "1");
  await reports.shouldShowActivityRow("Tool calls", "1");

  reports.blurBucket(11);

  await reports.shouldShowActivityRow("Tool calls", "4");

  reports.chooseReport("Tools");
  reports.chooseMetric("Calls");
  await reports.chooseRange(range);

  await reports.shouldShowSmoothActivityChart();

  reports.chooseMetric("Failure rate");

  reports.shouldShowFailureRateLines();
});

test("manual refresh keeps scope and report while recovery makes new counts visible", async () => {
  await reports.openActivity();
  await reports.chooseScope("Current session");
  reports.chooseReport("Messages");
  reports.givenAppendedActivity();

  reports.refreshActivity();

  await reports.shouldShowActivityTotals({ human: 2, assistant: 4, toolCalls: 5 });
  reports.failNextActivityRefresh();

  reports.refreshActivity();

  await reports.shouldShowActivityState("error");

  reports.refreshActivity();

  await reports.shouldShowActivityState("ready");
  await reports.shouldShowActivityTotals({ human: 2, assistant: 4, toolCalls: 5 });
});

test.each(["loading", "empty", "error"] as const)("shows an honest %s state instead of fabricated totals", async (state) => {
  await reports.openActivity(state);

  await reports.shouldShowActivityState(state);
});

test("a delayed refresh cannot overwrite a newly selected project", async () => {
  await reports.openActivity();
  await reports.chooseScope("Current session");
  reports.chooseReport("Messages");
  reports.deferNextActivityResponse();

  reports.refreshActivity();
  await reports.chooseScope("chat");
  await reports.releaseDeferredActivityResponse();

  await reports.shouldShowActivityTotals({ human: 4, assistant: 5, toolCalls: 6 });
});

test("an unsaved current session never falls back to another session's recorded data", async () => {
  reports.givenActiveSession("unsaved");
  await reports.openActivity();

  await reports.chooseScope("Current session");

  await reports.shouldShowActivityState("noHistory");
});

test("many projects can be searched by name without exposing paths or hiding common scopes", async () => {
  reports.givenManyProjects();
  await reports.openActivity();

  reports.openScopePicker();

  await reports.shouldFocusProjectSearch();
  reports.shouldLimitProjectList(280);
  reports.shouldShowPinnedScopes();
  reports.shouldHideProjectPaths();

  reports.searchProjects("/repo/");

  reports.shouldShowNoMatchingProjects();
  reports.shouldShowPinnedScopes();

  reports.searchProjects("CHAT");

  reports.shouldShowProjectChoices(["chat"]);
  reports.shouldShowPinnedScopes();

  await reports.chooseScope("chat");

  await reports.shouldShowActivityTotals({ toolCalls: 6, failed: 1 });
  reports.shouldShowSelectedScope("chat");
});

test("empty search results retain pinned scopes and reopening clears the search", async () => {
  reports.givenManyProjects();
  await reports.openActivity();
  reports.openScopePicker();

  reports.searchProjects("no-such-project");

  reports.shouldShowNoMatchingProjects();
  reports.shouldShowPinnedScopes();

  await reports.chooseScope("Current session");

  await reports.shouldShowActivityTotals({ toolCalls: 4, failed: 1 });
  reports.openScopePicker();
  reports.shouldHaveProjectSearch("");
  await reports.shouldFocusProjectSearch();

  reports.dismissScopePicker();

  reports.shouldShowSelectedScope("Current session");
  await reports.shouldFocusScopeTrigger();
});

test("keyboard selection keeps duplicate project names separate by identity", async () => {
  reports.givenManyProjects();
  await reports.openActivity();
  reports.openScopePicker();
  reports.searchProjects("shared");

  reports.shouldShowProjectChoices(["shared", "shared"]);
  reports.shouldHideProjectPaths();

  reports.selectSecondMatchingProjectWithKeyboard();

  await reports.shouldRequestProject("second-shared");
  reports.shouldShowSelectedScope("shared");
  await reports.shouldFocusScopeTrigger();
});

test("Current session is unavailable outside a session and never aliases all projects", async () => {
  reports.givenActiveSession(null);
  await reports.openActivity();

  reports.shouldDisableCurrentSession();
  await reports.shouldShowActivityTotals({ toolCalls: 7, failed: 1 });
});
