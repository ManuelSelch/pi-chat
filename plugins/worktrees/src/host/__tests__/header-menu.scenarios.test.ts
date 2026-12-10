import { afterEach, beforeEach, test } from "vitest";
import { WorktreeHostDriver } from "./support/worktree-host-driver.js";

// Real Git and managed plugin RPC with narrow session-service ports.
let worktrees: WorktreeHostDriver;
beforeEach(async () => {
  worktrees = new WorktreeHostDriver();
  await worktrees.givenRepository();
  await worktrees.givenConversation({ saved: true, title: "Keep source", messages: [{ role: "user", text: "Existing conversation" }] });
  await worktrees.requestMove({ branch: "feat/current" });
});
afterEach(async () => { await worktrees.dispose(); });

test("New session creates an empty conversation in the existing linked checkout", async () => {
  await worktrees.requestFreshSession("current");

  await worktrees.shouldHaveActiveConversation({ messages: [] });
  await worktrees.shouldHaveActiveConversationCount(2);
  await worktrees.shouldUseCheckout("feat/current");
  await worktrees.shouldRetainSourceConversation();
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldKeepPrimaryCheckout();
});

test("New in main opens a session on develop when develop is checked out in the primary directory", async () => {
  await worktrees.renamePrimaryBranch("develop");

  await worktrees.requestFreshSession("primary");

  await worktrees.shouldHaveActiveConversation({ messages: [] });
  await worktrees.shouldHaveActiveConversationCount(2);
  await worktrees.shouldUseCheckout("develop");
  await worktrees.shouldRetainSourceConversation();
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldKeepPrimaryCheckout();
});

test("failed primary-session initialization leaves the source usable and can be retried", async () => {
  await worktrees.givenNextTargetInitializationFails();

  await worktrees.requestFreshSession("primary");

  await worktrees.shouldFail("session-initialization");
  await worktrees.shouldUseCheckout("feat/current");
  await worktrees.shouldHaveActiveConversationCount(1);
  await worktrees.shouldRetainSourceConversation();
  await worktrees.shouldHaveLinkedWorktreeCount(1);

  await worktrees.requestFreshSession("primary");

  await worktrees.shouldUseCheckout("main");
  await worktrees.shouldHaveActiveConversationCount(2);
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldKeepPrimaryCheckout();
});
