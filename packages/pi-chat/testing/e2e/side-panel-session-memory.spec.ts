import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
});
test.afterEach(async () => { await app.dispose(); });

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
