// @vitest-environment jsdom
import { afterEach, beforeEach, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Real plugin/Mantine rendering with controlled host replies.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "feat/current" }); });
afterEach(async () => { await ui.dispose(); });

test("the branch control opens the worktree action menu", async () => {
  await ui.openMenu();

  await ui.shouldShowMenu(["New session", "New in main", "Move", "Merge", "Remove"]);
  await ui.shouldHaveNoOpenForm();
  await ui.shouldHaveUnavailableMenuActions(["Merge", "Remove"]);
  await ui.shouldHaveNoRequests();
  await ui.shouldNotNavigate();
});

test("Move is explicitly selected from the menu and retains the current branch default", async () => {
  await ui.openMenu();
  await ui.chooseMenuAction("Move");

  await ui.shouldOfferBase("feat/current");
  await ui.shouldHaveMinimalForm("move");
  await ui.setTarget({ branch: "feat/next" });
  await ui.submit();

  await ui.shouldRequestMove({ sessionId: "source", branch: "feat/next", base: "feat/current" });
});

test("New session opens a fresh conversation in the same checkout without creating a worktree", async () => {
  await ui.openMenu();

  await ui.chooseMenuAction("New session");

  await ui.shouldRequestFreshSession("current");
  await ui.shouldFocusFreshSession();
  await ui.shouldHaveNoOpenForm();
});

test("New in main opens a fresh conversation in the primary checkout without moving the source", async () => {
  await ui.openMenu();

  await ui.chooseMenuAction("New in main");

  await ui.shouldRequestFreshSession("primary");
  await ui.shouldFocusFreshSession();
  await ui.shouldHaveNoOpenForm();
});

test("dismissing the menu leaves the current conversation untouched", async () => {
  await ui.openMenu();

  await ui.dismissMenu();

  await ui.shouldHaveNoOpenMenu();
  await ui.shouldHaveNoOpenForm();
  await ui.shouldHaveNoRequests();
  await ui.shouldNotNavigate();
});

test("a failed fresh-session action is visible and does not change selection", async () => {
  await ui.failNextFreshSession();
  await ui.openMenu();

  await ui.chooseMenuAction("New in main");

  await ui.shouldShowFreshSessionFailure();
  await ui.shouldNotNavigate();

  await ui.openMenu();
  await ui.chooseMenuAction("New in main");

  await ui.shouldFocusFreshSession();
});
