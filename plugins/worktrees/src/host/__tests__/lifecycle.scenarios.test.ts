import { afterEach, beforeEach, test } from "vitest";
import { WorktreeHostDriver } from "./support/worktree-host-driver.js";

// Real Git/history policy through the managed plugin host contract.
let worktrees: WorktreeHostDriver;
beforeEach(async () => { worktrees = new WorktreeHostDriver(); await worktrees.givenRepository(); });
afterEach(async () => { await worktrees.dispose(); });

test("creates an empty session from the chosen base without changing the source", async () => {
  await worktrees.givenConversation({ saved: false, messages: [] });
  await worktrees.prepareBaseBranch("release/test");

  await worktrees.requestCreate({ branch: "feat/new-feature", base: "release/test" });

  await worktrees.shouldHaveWorktree("feat/new-feature", { base: "release/test" });
  await worktrees.shouldHaveActiveConversation({ messages: [] });
  await worktrees.shouldHaveActiveConversationCount(2);
  await worktrees.shouldNotArchiveOriginalHistory();
  await worktrees.shouldKeepPrimaryCheckout();
});

test("the fixed local main base never falls back to the current branch", async () => {
  await worktrees.givenConversation({ saved: true, messages: [] });
  await worktrees.renamePrimaryBranch("develop");

  await worktrees.requestCreate({ branch: "feat/launcher", base: "refs/heads/main" });

  await worktrees.shouldFail("invalid-branch");
  await worktrees.shouldHaveLinkedWorktreeCount(0);
  await worktrees.shouldKeepOriginalActiveAndUnarchived();
  await worktrees.shouldKeepPrimaryCheckout();
});

test("retrying fresh creation opens an empty second session instead of relocating the original", async () => {
  await worktrees.givenConversation({ saved: true, title: "Original", messages: [{ role: "user", text: "Plan first" }] });
  await worktrees.givenNextTargetInitializationFails();

  await worktrees.requestCreate({ branch: "feat/retry-create", base: "refs/heads/main" });
  await worktrees.shouldFail("session-initialization");
  await worktrees.shouldKeepOriginalActiveAndUnarchived();
  await worktrees.retrySessionEntry();

  await worktrees.shouldHaveActiveConversation({ messages: [] });
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldHaveActiveConversationCount(2);
  await worktrees.shouldNotArchiveOriginalHistory();
});

test("moves saved history and title, archives the original only after activation, and leaves source edits behind", async () => {
  const messages = [{ role: "user", text: "Plan feature" }, { role: "assistant", text: "Agreed implementation plan" }] as const;
  await worktrees.givenConversation({ saved: true, title: "Plan feature", messages });
  await worktrees.prepareUncommittedFile("local-note.txt", "Source-only note");

  await worktrees.requestMove({ branch: "feat/implement-plan" });

  await worktrees.shouldHaveWorktree("feat/implement-plan", { base: "main", absentFiles: ["local-note.txt"] });
  await worktrees.shouldHaveActiveConversation({ title: "Plan feature", messages });
  await worktrees.shouldArchiveOriginalHistoryAfterActivation();
  await worktrees.shouldHaveActiveConversationCount(1);
  await worktrees.shouldKeepPrimaryCheckout();
});

test("moves an unwritten empty session without an agent reply or a nonexistent history archive", async () => {
  await worktrees.givenConversation({ saved: false, messages: [] });

  await worktrees.requestMove({ branch: "feat/empty-session" });

  await worktrees.shouldHaveWorktree("feat/empty-session", { base: "main" });
  await worktrees.shouldHaveActiveConversation({ messages: [] });
  await worktrees.shouldHaveActiveConversationCount(1);
  await worktrees.shouldNotArchiveOriginalHistory();
  await worktrees.shouldKeepPrimaryCheckout();
});

test("refuses a busy session without interrupting it and admits Move after it becomes idle", async () => {
  await worktrees.givenConversation({ saved: true, messages: [] });
  await worktrees.givenWorkingSession();

  await worktrees.requestMove({ branch: "feat/after-planning" });

  await worktrees.shouldFail("session-busy");
  await worktrees.shouldKeepCurrentTurnRunning();
  await worktrees.shouldKeepOriginalActiveAndUnarchived();
  await worktrees.shouldHaveLinkedWorktreeCount(0);

  await worktrees.finishCurrentTurn();
  await worktrees.requestMove({ branch: "feat/after-planning" });

  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldArchiveOriginalHistoryAfterActivation();
});

test("rejects an occupied branch without switching or archiving the source", async () => {
  await worktrees.givenConversation({ saved: true, messages: [] });

  await worktrees.requestMove({ branch: "main" });

  await worktrees.shouldFail("branch-in-use");
  await worktrees.shouldKeepOriginalActiveAndUnarchived();
  await worktrees.shouldHaveLinkedWorktreeCount(0);
  await worktrees.shouldKeepPrimaryCheckout();
});

test("keeps the original on initialization failure and reuses the created checkout on retry", async () => {
  const messages = [{ role: "user", text: "Plan feature" }, { role: "assistant", text: "Agreed implementation plan" }] as const;
  await worktrees.givenConversation({ saved: true, title: "Plan feature", messages });
  await worktrees.givenNextTargetInitializationFails();

  await worktrees.requestMove({ branch: "feat/retry-entry" });

  await worktrees.shouldFail("session-initialization");
  await worktrees.shouldKeepOriginalActiveAndUnarchived();
  await worktrees.shouldHaveWorktree("feat/retry-entry", { base: "main" });
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldKeepPrimaryCheckout();

  await worktrees.retrySessionEntry();

  await worktrees.shouldHaveActiveConversation({ title: "Plan feature", messages });
  await worktrees.shouldArchiveOriginalHistoryAfterActivation();
  await worktrees.shouldHaveActiveConversationCount(1);
  await worktrees.shouldHaveLinkedWorktreeCount(1);
});

test("disabling the host plugin withdraws its contract without stopping sessions or removing worktrees", async () => {
  await worktrees.givenConversation({ saved: true, messages: [] });
  await worktrees.requestMove({ branch: "feat/optional-ui" });

  await worktrees.disablePlugin();
  await worktrees.requestMove({ branch: "feat/must-not-create" });

  await worktrees.shouldFail("plugin-unavailable");
  await worktrees.shouldHaveActiveConversationCount(1);
  await worktrees.shouldHaveLinkedWorktreeCount(1);
  await worktrees.shouldKeepActiveRuntimeUsable();
  await worktrees.shouldKeepPrimaryCheckout();
});
