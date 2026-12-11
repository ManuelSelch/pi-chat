import { afterEach, beforeEach, test } from "vitest";
import { WorktreeHostDriver } from "./support/worktree-host-driver.js";

// Managed plugin RPC with real Git and local bare remotes.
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

// This recovery case creates an extra clone and performs both rejected and successful RPC pushes.
test("remote divergence is not force-pushed and an explicit retry can succeed after reconciliation", { timeout: 15_000 }, async () => {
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

for (const mapping of [
  "+refs/heads/feat/lifecycle:refs/heads/main",
  "+refs/heads/*:refs/tags/*",
  "+refs/heads/*:refs/remotes/other/*",
  "+refs/heads/unrelated:refs/heads/unrelated",
]) {
  test(`push rejects unsafe configured fetch mapping ${mapping}`, async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true });
    await worktrees.givenPushRemote({ name: "origin" });
    await worktrees.givenPushFetchMapping(mapping);
    await worktrees.capturePushContext();
    await worktrees.requestPush({ remote: "origin", setUpstream: true });
    await worktrees.shouldRejectPushWithoutChanges("invalid-remote");
  });
}

test("push resolves a branch with a same-name tag and ignores implicit push refs and tags", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenPushTagCollision();
  await worktrees.givenImplicitPushConfiguration();
  await worktrees.capturePushContext();
  await worktrees.requestPush({ remote: "origin", setUpstream: true });
  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "feat/lifecycle" });
  await worktrees.shouldKeepPushSourceUnchanged();
});

test("a rejecting pre-push hook leaves upstream unset and publishes nothing", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenPrePushHook("reject");
  await worktrees.capturePushContext();
  await worktrees.requestPush({ remote: "origin", setUpstream: true });
  await worktrees.shouldRejectPushWithoutChanges("push-failed");
});

test("a pre-push HEAD race publishes only the captured SHA and configures only its captured branch", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenPrePushHook("advance-head");
  await worktrees.capturePushContext();
  await worktrees.requestPush({ remote: "origin", setUpstream: true });
  await worktrees.shouldPublishCurrentHead({ remote: "origin", branch: "feat/lifecycle" });
  await worktrees.shouldPreserveCapturedBranchUpstreamAfterHeadRace();
});

test("timeout after remote publication reports an unconfirmed outcome without setting upstream", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenRemotePushAcknowledgementTimeout();
  await worktrees.capturePushContext();
  await worktrees.requestPush({ remote: "origin", setUpstream: true });
  await worktrees.shouldReportUnconfirmedPublication();
}, 45_000);

test("confirmed publication is reported separately from upstream configuration failure", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin" });
  await worktrees.givenPrePushHook("block-config");
  await worktrees.capturePushContext();
  await worktrees.requestPush({ remote: "origin", setUpstream: true });
  await worktrees.shouldReportPublishedUpstreamFailure();
});

test("disabling Worktrees withdraws push RPC without publishing a branch", async () => {
  await worktrees.givenLifecycleCheckout({ committedChange: true });
  await worktrees.givenPushRemote({ name: "origin", upstreamBranch: "feat/lifecycle" });
  await worktrees.capturePushContext();
  await worktrees.disablePlugin();

  await worktrees.requestPush();

  await worktrees.shouldRejectPushWithoutChanges("plugin-unavailable");
});
