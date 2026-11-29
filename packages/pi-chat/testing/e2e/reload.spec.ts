import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;

test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
});

test.afterEach(async () => {
  await app.dispose();
});

test("reload starts at Home with no selected session and keeps conversations available", async () => {
  const session = await app.sessions.create({ responses: [{ prompt: "Hello", reply: "Welcome back" }] });
  await app.chat.sendPrompt("Hello");
  await app.chat.shouldShowAssistantReply("Welcome back");

  await app.sessions.create({ responses: [] });
  await app.sessions.switchTo(session);

  await app.browser.reload();

  await app.home.shouldBeVisible();
  await app.sessions.shouldHaveCount(2);
  await app.sessions.switchTo(session);
  await app.sessions.shouldBeSelected(session);
  await app.chat.shouldShowUserMessage("Hello");
  await app.chat.shouldShowAssistantReply("Welcome back");
  await app.chat.shouldBeIdle();
});
