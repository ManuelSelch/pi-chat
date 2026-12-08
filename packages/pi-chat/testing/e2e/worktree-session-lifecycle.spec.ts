import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

// Draft for approval: thin application composition only. Feature behavior lives in plugins/worktrees.
// New driver methods explicitly throw; these are not behavioral red/green tests yet.
let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {
    projectName: "worktree-lifecycle", projectBranch: "main",
  });
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app?.dispose(); });

test("header creation opens an empty conversation and preserves the source draft", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("Keep this source draft");

  await app.sessions.openWorktreeCreation();
  const created = await app.sessions.createWorktree({ branch: "feat/new-feature", base: "main", responses: [] });

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("");
  await app.sessions.shouldBeSelected(created);
  await app.chat.shouldHaveMessageCount(0);
  await app.sessions.shouldHaveCount(2);
  await app.sessions.switchTo(source);
  await app.focus.shouldHaveDraft("Keep this source draft");
});

for (const width of [1024, 390]) {
  test(`header Move keeps the conversation, draft, focus and real tool context at ${width}px`, async () => {
    await app.browser.setViewport(width);
    const source = await app.sessions.create({ responses: [{ prompt: "Plan feature", reply: "Agreed implementation plan" }] });
    await app.chat.sendPrompt("Plan feature");
    await app.chat.shouldShowAssistantReply("Agreed implementation plan");
    await app.focus.typeWithoutRefocusing("Implement the agreed plan");

    await app.sessions.openWorktreeMove();
    await app.sessions.moveToWorktree(source, { branch: "feat/implement-plan" });

    await app.focus.shouldBeOnComposer();
    await app.focus.shouldHaveDraft("Implement the agreed plan");
    await app.sessions.shouldBeSelected(source);
    await app.chat.shouldShowUserMessage("Plan feature");
    await app.chat.shouldShowAssistantReply("Agreed implementation plan");
    await app.chat.shouldHaveMessageCount(2);
    await app.sessions.shouldRetainMovedTitle(source);
    await app.sessions.shouldHaveCount(1);
    await app.sessions.shouldRunToolsInWorktree(source, "feat/implement-plan");
    await app.projects.shouldKeepPrimaryCheckout();
  });
}

test("moving an unwritten session hands its runtime-keyed draft to the new conversation", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("First implementation message");

  await app.sessions.openWorktreeMove();
  await app.sessions.moveToWorktree(source, { branch: "feat/empty-session" });

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("First implementation message");
  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldHaveMessageCount(0);
  await app.sessions.shouldHaveCount(1);
});

test("closing Move restores composer focus and the original draft", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("Continue discussing on main");
  await app.sessions.openWorktreeMove();

  await app.focus.dismissDialog("Move session to worktree");

  await app.focus.typeWithoutRefocusing(" without moving");
  await app.focus.shouldHaveDraft("Continue discussing on main without moving");
  await app.sessions.shouldBeSelected(source);
  await app.sessions.shouldHaveCount(1);
});
