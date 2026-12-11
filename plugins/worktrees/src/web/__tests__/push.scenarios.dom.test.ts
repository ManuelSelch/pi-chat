// @vitest-environment jsdom
import { afterEach, beforeEach, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Actual plugin command hooks and Mantine views, with controlled host replies.
// This boundary does not prove shell quickswitcher filtering, keyboard navigation or Git.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "feat/current" }); });
afterEach(async () => { await ui.dispose(); });

test("configured-upstream push shows progress, blocks duplicate submission and keeps the selected session", async () => {
  await ui.givenPushContext({ upstream: "origin/review", ahead: 3 });
  await ui.deferPushReply();

  await ui.runWorktreeCommand("push");

  await ui.shouldShowPushProgress("origin/review");
  await ui.shouldHavePushRequestCount(1);
  await ui.shouldBlockDuplicatePush();

  await ui.completePushReply("success");

  await ui.shouldShowPushSuccess("origin/review");
  await ui.shouldNotNavigate();
});

test("first push requires confirmation of the chosen remote before setting upstream", async () => {
  await ui.givenPushContext({ remotes: ["origin", "review"] });

  await ui.runWorktreeCommand("push");

  await ui.shouldHavePushRequestCount(0);
  await ui.choosePushRemote("review");
  await ui.shouldExplainPushUpstream("review/feat/current");

  await ui.confirmPush();

  await ui.shouldRequestPush({ sessionId: "source", remote: "review", setUpstream: true });
  await ui.shouldNotNavigate();
});

test("push rejection stays visible and retries only after an explicit user action", async () => {
  await ui.givenPushContext({ upstream: "origin/feat/current", ahead: 3 });
  await ui.deferPushReply();
  await ui.runWorktreeCommand("push");
  await ui.completePushReply("push-rejected");

  await ui.shouldShowPushRejection();
  await ui.shouldHavePushRequestCount(1);

  await ui.confirmPush();

  await ui.shouldHavePushRequestCount(2);
  await ui.shouldNotNavigate();
});

for (const state of ["no-remote", "detached-head", "up-to-date", "session-busy", "disconnected"] as const) {
  test(`push action explains why ${state} is unavailable`, async () => {
    await ui.givenPushUnavailable(state);

    await ui.shouldHaveDisabledPushCommand(state);
    await ui.shouldHavePushRequestCount(0);
    await ui.shouldNotNavigate();
  });
}

test("a push reply from a previous session never opens a result in the new session", async () => {
  await ui.givenPushContext({ upstream: "origin/feat/current", ahead: 3 });
  await ui.deferPushReply();
  await ui.runWorktreeCommand("push");
  await ui.givenSession({ id: "other", status: "idle", branch: "feat/other" });

  await ui.completePushReply("success");

  await ui.shouldHaveNoStalePushResult();
  await ui.shouldNotNavigate();
});

for (const field of ["remote-configuration", "head", "path", "upstream"] as const) {
  test(`first-push consent never silently accepts a changed ${field}`, async () => {
    await ui.givenPushContext({ remotes: ["origin"] });
    await ui.runWorktreeCommand("push");
    await ui.shouldExplainPushUpstream("origin/feat/current");

    await ui.changePushConsentContext(field);
    await ui.confirmPush();

    await ui.shouldRejectChangedPushConsent();
    await ui.shouldNotNavigate();
  });
}
