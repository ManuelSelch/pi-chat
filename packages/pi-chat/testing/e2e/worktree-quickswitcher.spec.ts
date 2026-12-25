import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

// Actual shell, plugin and focus integration; Push uses a disposable local bare remote.
let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, { projectName: "worktree-quickswitcher", projectBranch: "main" });
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app?.dispose(); });

for (const width of [1024, 390]) {
  test(`keyboard creation and Back preserve the search and source draft at ${width}px`, async () => {
    await app.browser.setViewport(width);
    const source = await app.sessions.create({ responses: [] });
    await app.focus.typeWithoutRefocusing("Keep my source draft");

    await app.quickOpen.openCommands();
    await app.quickOpen.cycleCategory();
    await app.quickOpen.shouldHaveSearch("");
    await app.quickOpen.openCommands();
    await app.quickOpen.typeCommand("worktree");
    await app.quickOpen.shouldHaveSelectedAction("New worktree");
    await app.quickOpen.activateSelected();

    await app.sessions.shouldShowWorktreeForm("create");
    await app.quickOpen.shouldHaveSingleWorkspaceDialog();

    await app.sessions.backFromWorktreeCreation();

    await app.quickOpen.shouldHaveSearch("/worktree");
    await app.quickOpen.shouldHaveSelectedAction("New worktree");

    await app.quickOpen.activateSelected();
    const created = await app.sessions.createWorktree({ branch: "feat/keyboard-create", responses: [] });

    await app.focus.shouldBeOnComposer();
    await app.focus.shouldHaveDraft("");
    await app.sessions.shouldBeSelected(created);
    await app.sessions.switchTo(source);
    await app.focus.shouldHaveDraft("Keep my source draft");
  });
}

test("the Home plus opens a fresh worktree without a selected chat", async () => {
  const prior = await app.sessions.create({ responses: [] });
  await app.sessions.close(prior);

  await app.quickOpen.openCommands();
  await app.quickOpen.search("/ worktree");
  await app.quickOpen.shouldShowWorktreeActionNamesOnly();
  await app.quickOpen.close();

  await app.sessions.openHomeWorktreeCreation();
  const created = await app.sessions.createWorktree({ branch: "feat/home-launcher", responses: [] });

  await app.sessions.shouldBeSelected(created);
  await app.focus.shouldBeOnComposer();
  await app.chat.shouldHaveMessageCount(0);
  await app.sessions.shouldHaveCount(1);
});

test("the branch opens compact filtered actions and closes back to the unchanged composer", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.focus.typeWithoutRefocusing("Keep discussing");

  await app.sessions.openWorktreeActions();

  await app.quickOpen.shouldHaveSearch("/ worktree");
  await app.quickOpen.shouldShowWorktreeActionNamesOnly();
  await app.sessions.shouldHaveUnifiedWorktreeControl();
  await app.quickOpen.shouldHaveSingleWorkspaceDialog();

  await app.quickOpen.close();

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Keep discussing");
  await app.sessions.shouldBeSelected(source);
});

test("keyboard first push publishes the displayed branch and leaves the conversation in place", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.projects.givenLocalPushRemote();
  await app.focus.typeWithoutRefocusing("Continue after pushing");

  await app.quickOpen.open();
  await app.quickOpen.search("push");
  await app.quickOpen.activateSelected();

  await app.sessions.shouldOfferPushUpstream("origin/main");
  await app.quickOpen.shouldHaveSingleWorkspaceDialog();

  await app.sessions.confirmBranchPush();

  await app.sessions.shouldShowBranchPushSuccess("origin/main");
  await app.projects.shouldHavePushedBranch("main");

  await app.quickOpen.close();

  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Continue after pushing");
  await app.sessions.shouldBeSelected(source);
  await app.sessions.shouldHaveCount(1);
});

test("disabling Worktrees removes its actions and restores normal search without breaking chat", async () => {
  const source = await app.sessions.create({ responses: [] });
  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", false);
  await app.settings.close();

  await app.quickOpen.open();
  await app.quickOpen.search("/ worktree");

  await app.quickOpen.shouldHaveNoWorktreeActions();

  await app.quickOpen.close();
  await app.settings.open();
  await app.settings.setPluginEnabled("Worktrees", true);
  await app.settings.close();
  await app.sessions.openWorktreeActions();

  await app.quickOpen.shouldShowWorktreeActionNamesOnly();

  await app.quickOpen.close();

  await app.sessions.shouldBeSelected(source);
  await app.focus.shouldBeOnComposer();
});
