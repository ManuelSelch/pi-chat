import { test } from "../infra/e2e/fixtures.js";
import { BrowserSavedServersDriver } from "../infra/e2e/browser-saved-servers-driver.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("returns to the original workspace from an unreachable host without the Saved Servers plugin", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    const servers = new BrowserSavedServersDriver(page);
    await servers.makePeerUnavailableWithoutPlugin();
    await servers.connectToSavedServer("Remote");
    await servers.shouldOfferRecoveryWithoutPicker();
    await servers.backToOriginalWorkspace();
    await app.sessions.create({ responses: [{ prompt: "Working locally", reply: "Local session restored." }] });
    await app.chat.sendPrompt("Working locally");
    await app.chat.shouldShowAssistantReply("Local session restored.");
  } finally { await app.dispose(); }
});
