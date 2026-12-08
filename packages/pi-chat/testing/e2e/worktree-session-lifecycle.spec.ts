import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

// Draft for approval: new driver methods deliberately throw until implemented.
// This is scaffolded coverage, not a reproduced behavioral failure or a passing test.
let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {
    projectName: "worktree-lifecycle", projectBranch: "main",
  });
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app?.dispose(); });

test("creates an empty worktree session from the chosen base without changing the source conversation", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.projects.prepareWorktreeBase("release/test");
  await app.focus.typeWithoutRefocusing("Keep this source draft");

  await app.sessions.openWorktreeCreation();
  const created = await app.sessions.createWorktree({ branch: "feat/new-feature", base: "release/test", responses: [] });

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("");
  await app.sessions.shouldBeSelected(created);
  await app.chat.shouldHaveMessageCount(0);
  await app.projects.shouldHaveWorktree("feat/new-feature", { base: "release/test" });
  await app.projects.shouldKeepPrimaryCheckout();
  await app.sessions.shouldHaveCount(2);
  await app.sessions.switchTo(source);
  await app.focus.shouldHaveDraft("Keep this source draft");
});

for (const width of [1024, 390]) {
  test(`moves the existing conversation and draft into a worktree at ${width}px`, async () => {
    await app.browser.setViewport(width);
    const source = await app.sessions.create({ responses: [{ prompt: "Plan feature", reply: "Agreed implementation plan" }] });
    await app.chat.sendPrompt("Plan feature");
    await app.chat.shouldShowAssistantReply("Agreed implementation plan");
    await app.projects.prepareUncommittedFile("local-note.txt", "Source-only note");
    await app.focus.typeWithoutRefocusing("Implement the agreed plan");

    await app.sessions.openWorktreeMove();
    await app.sessions.shouldOfferWorktreeBase("main");
    await app.sessions.moveToWorktree(source, { branch: "feat/implement-plan" });

    await app.focus.shouldBeOnComposer();
    await app.focus.shouldHaveDraft("Implement the agreed plan");
    await app.sessions.shouldBeSelected(source);
    await app.chat.shouldShowUserMessage("Plan feature");
    await app.chat.shouldShowAssistantReply("Agreed implementation plan");
    await app.chat.shouldHaveMessageCount(2);
    await app.sessions.shouldRetainMovedTitle(source);
    await app.sessions.shouldHaveCount(1);
    await app.sessions.shouldKeepArchivedSource(source);
    await app.projects.shouldHaveWorktree("feat/implement-plan", { base: "main", absentFiles: ["local-note.txt"] });
    await app.projects.shouldKeepPrimaryCheckout();
    await app.sessions.shouldRunToolsInWorktree(source, "feat/implement-plan");
    await app.projects.shouldKeepPrimaryCheckout();
  });
}

test("moves an unwritten empty session without requiring an agent reply", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("First implementation message");

  await app.sessions.openWorktreeMove();
  await app.sessions.moveToWorktree(source, { branch: "feat/empty-session" });

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("First implementation message");
  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldHaveMessageCount(0);
  await app.sessions.shouldHaveCount(1);
  await app.projects.shouldHaveWorktree("feat/empty-session", { base: "main" });
  await app.projects.shouldKeepPrimaryCheckout();
});

test("blocks Move while the session is working and allows it after completion", async () => {
  const source = await app.sessions.create({ responses: [
    { prompt: "Plan feature", reply: "Agreed implementation plan" },
    { prompt: "Check the plan", reply: "Plan checked", hold: true },
  ] });
  await app.chat.sendPrompt("Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.chat.sendPrompt("Check the plan");
  await app.chat.shouldBeSteering();

  await app.sessions.openWorktreeMove();

  await app.sessions.shouldBlockWorktreeMove();
  await app.projects.shouldHaveLinkedWorktreeCount(0);
  await app.focus.dismissDialog("Move session to worktree");
  await app.inbox.open();
  await app.inbox.finishResponse("Plan feature");
  await app.inbox.close();
  await app.chat.shouldShowAssistantReply("Plan checked");

  await app.sessions.openWorktreeMove();
  await app.sessions.moveToWorktree(source, { branch: "feat/after-planning" });

  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldShowAssistantReply("Plan checked");
  await app.sessions.shouldKeepArchivedSource(source);
  await app.projects.shouldHaveLinkedWorktreeCount(1);
});

test("rejects an occupied branch without switching or archiving the source session", async () => {
  const source = await app.sessions.create({ responses: [{ prompt: "Plan feature", reply: "Agreed implementation plan" }] });
  await app.chat.sendPrompt("Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.focus.typeWithoutRefocusing("Keep after failed creation");

  await app.sessions.openWorktreeMove();
  await app.sessions.submitRejectedWorktreeMove(source, { branch: "main" });

  await app.sessions.shouldShowWorktreeFailure("branch-in-use");
  await app.projects.shouldHaveLinkedWorktreeCount(0);
  await app.sessions.shouldKeepUnarchivedSource(source);
  await app.projects.shouldKeepPrimaryCheckout();
  await app.focus.dismissDialog("Move session to worktree");
  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.focus.shouldHaveDraft("Keep after failed creation");
});

test("retains the source on session-initialization failure and reuses the created worktree on retry", async () => {
  const source = await app.sessions.create({ responses: [{ prompt: "Plan feature", reply: "Agreed implementation plan" }] });
  await app.chat.sendPrompt("Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.focus.typeWithoutRefocusing("Draft survives retry");
  await app.sessions.failNextWorktreeSessionOpen();

  await app.sessions.openWorktreeMove();
  await app.sessions.submitRejectedWorktreeMove(source, { branch: "feat/retry-entry" });

  await app.sessions.shouldShowWorktreeFailure("session-initialization");
  await app.sessions.shouldKeepUnarchivedSource(source);
  await app.projects.shouldHaveWorktree("feat/retry-entry", { base: "main" });
  await app.projects.shouldHaveLinkedWorktreeCount(1);
  await app.projects.shouldKeepPrimaryCheckout();

  await app.sessions.retryWorktreeMove(source);

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Draft survives retry");
  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.chat.shouldHaveMessageCount(2);
  await app.sessions.shouldKeepArchivedSource(source);
  await app.sessions.shouldHaveCount(1);
  await app.projects.shouldHaveLinkedWorktreeCount(1);
});

test("cancelling Move leaves the source conversation and draft ready to continue", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("Continue discussing on main");
  await app.sessions.openWorktreeMove();

  await app.focus.dismissDialog("Move session to worktree");

  await app.focus.typeWithoutRefocusing(" without moving");
  await app.focus.shouldHaveDraft("Continue discussing on main without moving");
  await app.sessions.shouldBeSelected(source);
  await app.sessions.shouldHaveCount(1);
  await app.projects.shouldHaveLinkedWorktreeCount(0);
  await app.projects.shouldKeepPrimaryCheckout();
});
