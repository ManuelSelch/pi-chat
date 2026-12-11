// @vitest-environment jsdom
import { afterEach, beforeEach, describe, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Draft for approval: real Mantine UI, controlled plugin RPC replies, no Git/browser.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "feat/current" }); });
afterEach(async () => { await ui.dispose(); });

describe("merge", () => {
  test("Merge shows the real primary branch and summary before archiving the current session", async () => {
    await ui.givenLifecycleContext({ targetBranch: "develop", commits: 3, files: 2, sessions: 2 });

    await ui.openLifecycle("merge");

    await ui.shouldShowMergeSummary({ source: "feat/current", target: "develop", commits: 3, files: 2 });
    await ui.shouldExplainLifecycleConsequence("current-session-home");

    await ui.confirmLifecycle();

    await ui.shouldRequestLifecycle("merge", { sessionId: "source", remove: false });
    await ui.shouldCompleteWithoutSession();
  });

  test("Merge and remove explains archival of all referencing sessions", async () => {
    await ui.givenLifecycleContext({ sessions: 2 });
    await ui.openLifecycle("merge");

    await ui.setRemoveAfterMerge(true);

    await ui.shouldExplainLifecycleConsequence("all-sessions-home");

    await ui.confirmLifecycle();

    await ui.shouldRequestLifecycle("merge", { sessionId: "source", remove: true });
    await ui.shouldCompleteWithoutSession();
  });

  for (const risk of ["source-dirty", "primary-dirty", "busy-sibling"] as const) {
    test(`Merge explains ${risk} and prevents submitting unsafe operations`, async () => {
      await ui.givenLifecycleContext({ dirty: risk === "source-dirty" ? "source" : risk === "primary-dirty" ? "primary" : undefined, busySibling: risk === "busy-sibling" });

      await ui.openLifecycle("merge");

      await ui.shouldBlockLifecycleConfirmation();
      await ui.shouldExplainLifecycleBlock(risk);
      await ui.shouldHaveNoRequests();
    });
  }

  test("a conflicting merge stays inline without navigating or requesting cleanup", async () => {
    await ui.givenLifecycleContext({});
    await ui.openLifecycle("merge");
    await ui.failNextLifecycleRequest("merge-conflict");

    await ui.confirmLifecycle();

    await ui.shouldShowLifecycleFailure("merge-conflict");
    await ui.shouldNotNavigate();
  });

  test("closing the confirmation preserves the current session without requests", async () => {
    await ui.givenLifecycleContext({});
    await ui.openLifecycle("merge");

    await ui.dismissLifecycle();

    await ui.shouldHaveNoOpenDialog();
    await ui.shouldHaveNoRequests();
    await ui.shouldNotNavigate();
  });

  test("the primary checkout never offers an enabled Merge action", async () => {
    await ui.givenLifecycleContext({ primary: true });

    await ui.openActions();

    await ui.shouldHaveUnavailableActions(["Merge worktree", "Remove worktree"]);
    await ui.shouldHaveNoRequests();
  });
});

describe("remove", () => {
  test("Remove warns about unmerged work and requires explicit dirty-file discard consent", async () => {
    await ui.givenLifecycleContext({ dirty: "source", merged: false, sessions: 2 });
    await ui.openLifecycle("remove");

    await ui.shouldWarnAboutUnmergedWork();
    await ui.shouldExplainLifecycleConsequence("all-sessions-home");
    await ui.shouldBlockLifecycleConfirmation();
    await ui.shouldHaveNoRequests();

    await ui.consentToDiscard();
    await ui.confirmLifecycle();

    await ui.shouldRequestLifecycle("remove", { sessionId: "source", discard: true });
    await ui.shouldCompleteWithoutSession();
  });

  test("closing the confirmation preserves the current session without requests", async () => {
    await ui.givenLifecycleContext({});
    await ui.openLifecycle("remove");

    await ui.dismissLifecycle();

    await ui.shouldHaveNoOpenDialog();
    await ui.shouldHaveNoRequests();
    await ui.shouldNotNavigate();
  });

  test("the primary checkout never offers an enabled Remove action", async () => {
    await ui.givenLifecycleContext({ primary: true });

    await ui.openActions();

    await ui.shouldHaveUnavailableActions(["Remove worktree"]);
    await ui.shouldHaveNoRequests();
  });

  test("removing a clean already-merged worktree needs no discard consent and opens no session", async () => {
    await ui.givenLifecycleContext({ merged: true, sessions: 1 });
    await ui.openLifecycle("remove");

    await ui.shouldExplainLifecycleConsequence("all-sessions-home");

    await ui.confirmLifecycle();

    await ui.shouldRequestLifecycle("remove", { sessionId: "source", discard: false });
    await ui.shouldCompleteWithoutSession();
  });
});
