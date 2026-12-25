import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, { projectBranch: "main" });
});
test.afterEach(async () => { await app.dispose(); });

test("scrolls labeled panel tabs independently of the launcher and toolbar", async () => {
  await app.browser.setViewport(1680);
  await app.sessions.create({ responses: [] });
  await app.projects.open();
  await app.projects.close();
  await app.files.open();
  await app.panel.shouldShowCompactTabLabel("Files");
  await app.panel.shouldFitTabsWithoutScrolling();
  await app.panel.openPlugin("Activity");
  await app.panel.openPlugin("Usage");
  await app.panel.openPlugin("Activity");
  await app.panel.shouldSelect("Activity");
  await app.panel.shouldInsetTabContent("Usage");
  await app.panel.shouldInsetTabContent("Activity");
  await app.panel.select("Files");

  await app.browser.setViewport(1140);
  await app.panel.shouldShowCompactTabLabel("Files");
  await app.panel.shouldShowToolbarRefresh("Files", "Refresh files");
  await app.panel.shouldSelect("Files");
  await app.panel.select("Changes");
  await app.panel.shouldSelect("Changes");
  await app.panel.shouldShowToolbarRefresh("Changes", "Refresh changes");

  await app.browser.setViewport(150);
  await app.panel.shouldScrollTabsWithoutScrollbar();
  await app.panel.shouldKeepLauncherInView();

  await app.browser.setViewport(1680);
  await app.panel.shouldShowCompactTabLabel("Changes");
  await app.panel.shouldSelect("Changes");
});

test("restores each session's sidebar visibility and selected tab independently", async () => {
  const first = await app.sessions.create({ responses: [] });
  await app.files.open();
  await app.panel.shouldSelect("Files");

  const second = await app.sessions.create({ responses: [] });
  await app.panel.shouldBeClosed();
  await app.changes.open();
  await app.panel.shouldSelect("Changes");

  await app.sessions.switchTo(first);
  await app.panel.shouldSelect("Files");
  await app.panel.toggle();

  await app.sessions.switchTo(second);
  await app.panel.shouldSelect("Changes");
  await app.sessions.switchTo(first);
  await app.panel.shouldBeClosed();
  await app.panel.toggle();
  await app.panel.shouldSelect("Files");
});

test("keeps Home separate and restores a session's expanded sidebar", async () => {
  const session = await app.sessions.create({ responses: [{ prompt: "Keep this session", reply: "Ready" }] });
  await app.chat.sendPrompt("Keep this session");
  await app.chat.shouldShowAssistantReply("Ready");
  await app.files.open();
  await app.panel.expand();
  await app.panel.shouldBeExpanded();

  await app.inbox.closeView();
  await app.panel.shouldBeClosed();
  await app.panel.toggle();

  await app.sessions.switchTo(session);
  await app.panel.shouldSelect("Files");
  await app.panel.shouldBeExpanded();

  await app.inbox.closeView();
  await app.home.shouldBeVisible();
  await app.panel.toggle();
  await app.panel.shouldBeClosed();
});
