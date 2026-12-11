// @vitest-environment jsdom
import { afterEach, beforeEach, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Real plugin/Mantine rendering with controlled host replies.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "feat/current" }); });
afterEach(async () => { await ui.dispose(); });

test("the branch control opens searchable worktree actions", async () => {
  await ui.openActions();

  await ui.shouldShowActions(["New worktree", "Move session to worktree", "Push branch", "Merge worktree", "Remove worktree", "New session", "New in main"]);
  await ui.shouldHaveNoOpenForm();
  await ui.shouldHaveAvailableActions(["Push branch", "Merge worktree", "Remove worktree"]);
  await ui.shouldHaveNoRequests();
  await ui.shouldNotNavigate();
});

test("Move is explicitly selected from search and retains the current branch default", async () => {
  await ui.openActions();
  await ui.chooseAction("Move session to worktree");

  await ui.shouldOfferBase("feat/current");
  await ui.shouldHaveMinimalForm("move");
  await ui.setTarget({ branch: "feat/next" });
  await ui.submit();

  await ui.shouldRequestMove({ sessionId: "source", branch: "feat/next", base: "feat/current" });
});

test("New session opens a fresh conversation in the same checkout without creating a worktree", async () => {
  await ui.openActions();

  await ui.chooseAction("New session");

  await ui.shouldRequestFreshSession("current");
  await ui.shouldFocusFreshSession();
  await ui.shouldHaveNoOpenForm();
});

test("New in main opens a fresh conversation in the primary checkout without moving the source", async () => {
  await ui.openActions();

  await ui.chooseAction("New in main");

  await ui.shouldRequestFreshSession("primary");
  await ui.shouldFocusFreshSession();
  await ui.shouldHaveNoOpenForm();
});

test("dismissing search leaves the current conversation untouched", async () => {
  await ui.openActions();

  await ui.dismissActions();

  await ui.shouldHaveNoOpenActions();
  await ui.shouldHaveNoOpenForm();
  await ui.shouldHaveNoRequests();
  await ui.shouldNotNavigate();
});

test("a failed fresh-session action is visible and does not change selection", async () => {
  await ui.failNextFreshSession();
  await ui.openActions();

  await ui.chooseAction("New in main");

  await ui.shouldShowFreshSessionFailure();
  await ui.shouldNotNavigate();

  await ui.openActions();
  await ui.chooseAction("New in main");

  await ui.shouldFocusFreshSession();
});
