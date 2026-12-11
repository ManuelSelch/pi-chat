import { afterEach, beforeEach, test } from "vitest";
import { WorktreeHostDriver } from "./support/worktree-host-driver.js";

// Draft for approval: managed plugin RPC with real Git and local bare remotes.
// New driver operations explicitly throw; scaffold failures are not behavioral red.
let worktrees: WorktreeHostDriver;
beforeEach(async () => { worktrees = new WorktreeHostDriver(); await worktrees.givenRepository(); });
afterEach(async () => { await worktrees.dispose(); });

test("push publishes only the current branch to its configured upstream", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true, dirty: "source", siblingSessions: 1 });
  await worktrees.givenPushRemote({ name: "origin", upstreamBranch: "review/quick-open" });
  await worktrees.capturePushContext();

  await worktrees.requestPush();

  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "review/quick-open" });
  await worktrees.shouldKeepPushSourceUnchanged();
  await worktrees.shouldKeepPrimaryCheckout();
  await worktrees.shouldHaveLinkedWorktreeCount(1);
});

test("first push sets upstream only after explicitly selecting a remote", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenPushRemote({ name: "review" });
  await worktrees.capturePushContext();

  await worktrees.requestPush({ remote: "review", setUpstream: true });

  await worktrees.shouldPublishCurrentHead({ remote: "review", branch: "feat/lifecycle" });
  await worktrees.shouldHavePushUpstream("review/feat/lifecycle");
  await worktrees.shouldKeepOtherPushRemotesUnchanged("review");
  await worktrees.shouldKeepPushSourceUnchanged();
});

test("a primary-checkout branch can also be pushed without creating a worktree", async () => {
  await worktrees.givenConversation({ saved: true, messages: [] });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.capturePushContext();

  await worktrees.requestPush({ remote: "origin", setUpstream: true });

  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "main" });
  await worktrees.shouldKeepPushSourceUnchanged();
  await worktrees.shouldHaveLinkedWorktreeCount(0);
});

for (const reason of ["no-remote", "detached-head", "upstream-required", "invalid-remote", "context-changed"] as const) {
  test(`push refuses ${reason} without changing local or remote branches`, async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true });
    await worktrees.givenPushBlocked(reason);

    await worktrees.requestPush();

    await worktrees.shouldRejectPushWithoutChanges(reason);
  });
}

test("remote divergence is not force-pushed and an explicit retry can succeed after reconciliation", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin", upstreamBranch: "feat/lifecycle", diverged: true });
  await worktrees.capturePushContext();

  await worktrees.requestPush();

  await worktrees.shouldRejectPushWithoutChanges("push-rejected");
  await worktrees.reconcilePushDivergence();
  await worktrees.capturePushContext();

  await worktrees.requestPush();

  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "feat/lifecycle" });
  await worktrees.shouldKeepPushSourceUnchanged();
});

test("an unavailable remote reports failure without setting upstream or changing the conversation", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin", unavailable: true });
  await worktrees.capturePushContext();

  await worktrees.requestPush({ remote: "origin", setUpstream: true });

  await worktrees.shouldRejectPushWithoutChanges("push-failed");
});

test("a working sibling blocks push until idle without interrupting the turn", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1, busySibling: true });
  await worktrees.givenPushRemote({ name: "origin", upstreamBranch: "feat/lifecycle" });
  await worktrees.capturePushContext();

  await worktrees.requestPush();

  await worktrees.shouldRejectPushWithoutChanges("session-busy");
  await worktrees.finishSiblingTurn();
  await worktrees.capturePushContext();

  await worktrees.requestPush();

  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "feat/lifecycle" });
  await worktrees.shouldKeepPushSourceUnchanged();
});

test("disabling Worktrees withdraws push RPC without publishing a branch", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin", upstreamBranch: "feat/lifecycle" });
  await worktrees.capturePushContext();
  await worktrees.disablePlugin();

  await worktrees.requestPush();

  await worktrees.shouldRejectPushWithoutChanges("plugin-unavailable");
});
