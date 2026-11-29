import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("screenshots use minimal previews, stay with their draft and survive in sent history", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    const first = await app.sessions.create({ imageInput: true, responses: [{ prompt: "Fix this layout", reply: "Screenshot received." }] });
    await app.chat.editDraft("Fix this layout");
    await app.attachments.chooseImage();
    await app.sessions.close(first);
    await app.sessions.switchTo(first);
    await app.attachments.shouldHaveReadyImages(1);
    const second = await app.sessions.create({ responses: [] });
    await app.attachments.shouldHaveReadyImages(0);
    await app.sessions.switchTo(first);
    await app.attachments.shouldHaveReadyImages(1);
    await app.chat.shouldHaveDraft("Fix this layout");

    await app.attachments.send();

    await app.attachments.shouldShowSentImage();
    await app.chat.shouldShowAssistantReply("Screenshot received.");
    await app.sessions.switchTo(second);
    await app.sessions.switchTo(first);
    await app.browser.reload();
    await app.sessions.switchTo(first);
    await app.attachments.shouldShowSentImage();
    await app.restartBackend();
    await app.inbox.select("Fix this layout");
    await app.attachments.shouldShowSentImage();
  } finally { await app.dispose(); }
});

test("paste and drop share acquisition and commands retain attachments without running", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.sessions.create({ responses: [] });
    await app.attachments.pasteImage();
    await app.attachments.shouldHaveReadyImages(1);
    await app.attachments.dropImage();
    await app.attachments.shouldHaveReadyImages(2);
    await app.attachments.removeImage();
    await app.attachments.shouldHaveReadyImages(1);
    await app.attachments.shouldRejectCommand();
    await app.attachments.removeImage();
    await app.attachments.shouldHaveReadyImages(0);
  } finally { await app.dispose(); }
});
