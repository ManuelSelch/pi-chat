import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";
import { worktreeCommandFixture } from "../infra/pi-chat/fixtures/worktree-command-fixture.js";

// Draft for approval. Worktrees is not implemented; new driver assertions explicitly throw.
let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {
    projectName: "optional-worktrees", projectBranch: "main",
    extensions: [worktreeCommandFixture],
  });
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app?.dispose(); });

test("disabling Worktrees removes only its controls and re-enabling restores one set", async () => {
  const source = await app.sessions.create({ responses: [
    { prompt: "Plan feature", reply: "Agreed implementation plan" },
    { prompt: "Continue without worktree controls", reply: "Ordinary chat still works" },
  ] });
  await app.chat.sendPrompt("Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.focus.typeWithoutRefocusing("Continue without worktree controls");
  await app.sessions.shouldHaveWorktreeControls(true);

  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", false);
  await app.settings.close();

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Continue without worktree controls");
  await app.sessions.shouldHaveWorktreeControls(false);
  await app.sessions.shouldBeSelected(source);
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.sessions.shouldHaveCount(1);
  await app.projects.shouldHaveLinkedWorktreeCount(0);

  await app.focus.submitDraft();

  await app.chat.shouldShowAssistantReply("Ordinary chat still works");
  await app.projects.shouldKeepPrimaryCheckout();

  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", true);
  await app.settings.close();

  await app.sessions.shouldHaveWorktreeControls(true);
  await app.sessions.shouldBeSelected(source);
  await app.sessions.shouldHaveCount(1);
  await app.projects.shouldHaveLinkedWorktreeCount(0);
});

test("disabling Worktrees keeps an existing worktree conversation, draft and branch context usable", async () => {
  const source = await app.sessions.create({ responses: [{ prompt: "Plan feature", reply: "Agreed implementation plan" }] });
  await app.chat.sendPrompt("Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.sessions.openWorktreeMove();
  await app.sessions.moveToWorktree(source, { branch: "feat/optional-ui" });
  await app.focus.shouldBeOnComposer();
  await app.focus.typeWithoutRefocusing("Keep working in this feature");

  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", false);
  await app.settings.close();

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Keep working in this feature");
  await app.sessions.shouldHaveWorktreeControls(false);
  await app.inbox.shouldShowHeaderWorktree("feat/optional-ui", "Plan feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.sessions.shouldHaveCount(1);
  await app.sessions.shouldKeepArchivedSource(source);
  await app.projects.shouldHaveWorktree("feat/optional-ui", { base: "main" });
  await app.sessions.shouldRunToolsInWorktree(source, "feat/optional-ui");
  await app.projects.shouldKeepPrimaryCheckout();

  const other = await app.sessions.create({ responses: [] });
  await app.sessions.switchTo(source);

  await app.focus.shouldHaveDraft("Keep working in this feature");
  await app.chat.shouldShowAssistantReply("Agreed implementation plan");
  await app.sessions.shouldHaveWorktreeControls(false);
  await app.sessions.shouldHaveCount(2);
  await app.projects.shouldHaveLinkedWorktreeCount(1);
  await app.sessions.switchTo(other);
  await app.sessions.shouldBeSelected(other);
});

test("native worktree commands still create and enter a checkout when the UI plugin is disabled", async () => {
  await app.sessions.create({ responses: [] });
  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", false);
  await app.settings.close();
  await app.sessions.shouldHaveWorktreeControls(false);

  await app.chat.sendPrompt("/worktree create feature/new-checkout");

  await app.inbox.open();
  await app.inbox.shouldShowWorktreeSession("optional-worktrees", "feature/new-checkout");
  await app.projects.shouldHaveWorktree("feature/new-checkout", { base: "main" });
  await app.projects.shouldHaveLinkedWorktreeCount(1);
  await app.quickOpen.open();
  await app.quickOpen.shouldShowWorktreeSession("optional-worktrees", "feature/new-checkout");
});
