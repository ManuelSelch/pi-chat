// @vitest-environment jsdom
import { afterEach, beforeEach, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Supporting regression coverage for review findings; approved menu outcomes are unchanged.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "feat/current" }); });
afterEach(async () => { await ui.dispose(); });

test("background checkout lookup failures do not open a dialog", async () => {
  await ui.givenUnavailableCheckoutContext();

  await ui.shouldHaveNoOpenDialog();
  await ui.shouldHaveNoFreshSessionFailure();
  await ui.shouldNotNavigate();
});

test("late fresh-session success does not override a newer session selection", async () => {
  await ui.deferFreshSession();
  await ui.openMenu();
  await ui.chooseMenuAction("New session");
  await ui.givenSession({ id: "other", status: "idle", branch: "feat/other" });

  await ui.completeFreshSession();

  await ui.shouldNotNavigate();
  await ui.shouldHaveNoFreshSessionFailure();
});

test("late fresh-session failure is not displayed on another session", async () => {
  await ui.deferFreshSession();
  await ui.openMenu();
  await ui.chooseMenuAction("New in main");
  await ui.givenSession({ id: "other", status: "idle", branch: "feat/other" });

  await ui.completeFreshSession(true);

  await ui.shouldNotNavigate();
  await ui.shouldHaveNoFreshSessionFailure();
});

test("switching from creation to the branch menu keeps keyboard focus in the menu", async () => {
  await ui.open("create");

  await ui.switchCreationToMenu();

  await ui.shouldKeepMenuFocus();
  await ui.shouldHaveNoRequests();
});
