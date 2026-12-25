import { afterEach, beforeEach, describe, test } from "vitest";
import { WorktreeHostDriver } from "./support/worktree-host-driver.js";

// Draft for approval. Real Git + managed plugin RPC; new driver mechanics explicitly throw.
let worktrees: WorktreeHostDriver;
beforeEach(async () => { worktrees = new WorktreeHostDriver(); await worktrees.givenRepository(); });
afterEach(async () => { await worktrees.dispose(); });

describe("merge", () => {
  test("merges into the primary checkout's actual branch and archives only the current session", async () => {
    await worktrees.renamePrimaryBranch("develop");
    await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1, diverged: true });

    await worktrees.requestMerge({ remove: false });

    await worktrees.shouldHaveMergedInto("develop");
    worktrees.shouldHaveMergeCommitInto("develop");
    await worktrees.shouldHaveClosedAndArchivedSessions("current");
    await worktrees.shouldKeepSiblingSessionsUsable();
    await worktrees.shouldRetainFeatureBranchAndHistory();
    await worktrees.shouldHaveLinkedWorktreeCount(1);
    await worktrees.shouldNotCreateReplacementSession();
  });

  test("merge and remove archives every referencing session and retains branch and history", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1 });

    await worktrees.requestMerge({ remove: true });

    await worktrees.shouldHaveMergedInto("main");
    worktrees.shouldHaveFastForwarded();
    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldRetainFeatureBranchAndHistory();
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldNotCreateReplacementSession();
  });

  test("merges when both checkouts only carry Pi's own untracked metadata", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true });
    await worktrees.prepareInfrastructureFiles();

    await worktrees.requestMerge({ remove: false });

    await worktrees.shouldHaveMergedInto("main");
    await worktrees.shouldHaveClosedAndArchivedSessions("current");
    await worktrees.shouldHaveLinkedWorktreeCount(1);
  });

  for (const dirty of ["source", "primary"] as const) {
    test(`refuses merging with a dirty ${dirty} checkout without closing sessions`, async () => {
      await worktrees.givenLifecycleCheckout({ committedChange: true, dirty });

      await worktrees.requestMerge({ remove: false });

      await worktrees.shouldRejectLifecycleWithoutChanges("dirty-checkout");
    });
  }

  test("refuses merge while a sibling session is working and allows retry when idle", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1, busySibling: true });

    await worktrees.requestMerge({ remove: false });

    await worktrees.shouldRejectLifecycleWithoutChanges("session-busy");
    await worktrees.finishSiblingTurn();

    await worktrees.requestMerge({ remove: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("current");
  });

  test("a conflicting merge aborts cleanly and retains sessions and checkout for recovery", async () => {
    await worktrees.givenLifecycleCheckout({ conflict: true });

    await worktrees.requestMerge({ remove: true });

    await worktrees.shouldRejectLifecycleWithoutChanges("merge-conflict");
    await worktrees.shouldHaveNoMergeInProgress();
  });

  test("never merges the primary checkout", async () => {
    await worktrees.givenConversation({ saved: true, messages: [] });

    await worktrees.requestMerge({ remove: false });

    await worktrees.shouldRejectLifecycleWithoutChanges("primary-checkout");
  });

  test("successful merge with failed cleanup reports partial success and allows standalone removal retry", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true, locked: true });

    await worktrees.requestMerge({ remove: true });

    await worktrees.shouldHaveMergedInto("main");
    await worktrees.shouldReportCleanupFailureAndKeepSessions();
    await worktrees.shouldHaveLinkedWorktreeCount(1);

    await worktrees.unlockLifecycleCheckout();
    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldHaveLinkedWorktreeCount(0);
  });
});

describe("remove", () => {
  test("removes an unmerged worktree without deleting its branch or saved conversations", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1 });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldRetainFeatureBranchAndHistory();
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldKeepPrimaryCheckout();
    await worktrees.shouldNotCreateReplacementSession();
  });

  test("removes an unwritten session without trying to archive a nonexistent history file", async () => {
    await worktrees.givenLifecycleCheckout({ saved: false });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedUnwrittenSession();
    await worktrees.shouldNotArchiveOriginalHistory();
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldNotCreateReplacementSession();
  });

  test("removes a worktree that only carries Pi's own untracked metadata", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true });
    await worktrees.prepareInfrastructureFiles();

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldKeepPrimaryCheckout();
  });

  test("dirty removal needs explicit discard consent and preserves the primary checkout", async () => {
    await worktrees.givenLifecycleCheckout({ dirty: "source" });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldRejectLifecycleWithoutChanges("discard-required");

    await worktrees.requestRemove({ discard: true });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldKeepPrimaryCheckout();
  });

  test("refuses remove while a sibling session is working and allows retry when idle", async () => {
    await worktrees.givenLifecycleCheckout({ committedChange: true, siblingSessions: 1, busySibling: true });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldRejectLifecycleWithoutChanges("session-busy");
    await worktrees.finishSiblingTurn();

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
  });

  test("never removes the primary checkout", async () => {
    await worktrees.givenConversation({ saved: true, messages: [] });

    await worktrees.requestRemove({ discard: true });

    await worktrees.shouldRejectLifecycleWithoutChanges("primary-checkout");
  });

  test("a Git removal failure keeps the current session open and unarchived", async () => {
    await worktrees.givenLifecycleCheckout({ locked: true });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldRejectLifecycleWithoutChanges("git-failed");
  });

  test("removes a clean already-merged worktree and archives its existing saved session", async () => {
    await worktrees.givenLifecycleCheckout({ saved: true, committedChange: true, merged: true });

    await worktrees.requestRemove({ discard: false });

    await worktrees.shouldHaveClosedAndArchivedSessions("all");
    await worktrees.shouldRetainFeatureBranchAndHistory();
    await worktrees.shouldHaveLinkedWorktreeCount(0);
    await worktrees.shouldKeepPrimaryCheckout();
    await worktrees.shouldNotCreateReplacementSession();
  });
});
