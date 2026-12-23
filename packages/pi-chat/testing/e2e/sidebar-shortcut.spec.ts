import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, { projectName: "sidebar-shortcut" });
  await app.browser.setViewport(1280);
});
test.afterEach(async () => { await app?.dispose(); });

test("toggles the desktop sidebar while preserving the composer draft and focus", async () => {
  await app.sessions.create({ responses: [] });
  await app.projects.close();
  await app.focus.typeWithoutRefocusing("Keep this draft");

  await app.projects.toggleWithShortcut();

  await app.projects.shouldBeSidebar();
  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Keep this draft");

  await app.projects.toggleWithShortcut();

  await app.projects.shouldBeClosed();
  await app.focus.shouldBeOnComposer();
  await app.focus.shouldHaveDraft("Keep this draft");
});

test("toggles the desktop sidebar from Home without requiring a session", async () => {
  await app.projects.open();

  await app.projects.toggleWithShortcut();

  await app.projects.shouldBeClosed();
  await app.inbox.shouldShowHome();

  await app.projects.toggleWithShortcut();

  await app.projects.shouldBeSidebar();
  await app.inbox.shouldShowHome();
});

test("leaves Settings in control and allows toggling after dismissal", async () => {
  await app.sessions.create({ responses: [] });
  await app.projects.open();
  await app.focus.openSettings();

  await app.projects.toggleWithShortcut();

  await app.focus.shouldBeInsideSettings();
  await app.projects.shouldBeHiddenBySettings();

  await app.settings.close();
  await app.projects.shouldBeSidebar();
  await app.projects.toggleWithShortcut();

  await app.projects.shouldBeClosed();
  await app.focus.shouldBeOnComposer();
});
