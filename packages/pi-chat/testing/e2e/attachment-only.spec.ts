import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("image-only messages are delivered and unsupported models keep the draft", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.sessions.create({ imageInput: false, responses: [] });
    await app.attachments.chooseImage();
    await app.attachments.send();
    await app.attachments.shouldRetainUnsupportedModel();
    await app.attachments.removeImage();

    await app.sessions.create({ imageInput: true, responses: [{ prompt: "", reply: "An image without text." }] });
    await app.attachments.chooseImage();
    await app.attachments.send();
    await app.attachments.shouldShowSentImage();
    await app.chat.shouldShowAssistantReply("An image without text.");
  } finally { await app.dispose(); }
});
