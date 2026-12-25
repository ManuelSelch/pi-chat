import { test } from "../infra/e2e/fixtures.js";
import { BrowserSavedServersDriver } from "../infra/e2e/browser-saved-servers-driver.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("returns through Server settings when a host is unreachable and Saved Servers is disabled", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    const servers = new BrowserSavedServersDriver(page);
    await servers.makePeerUnavailableWithoutPlugin();
    await servers.connectToSavedServer("Remote");
    await servers.shouldLeaveRecoveryToSettings();
    await app.settings.open();
    await app.settings.selectSection("Server");
    await servers.backToOriginalWorkspace();
    await app.sessions.create({ responses: [{ prompt: "Working locally", reply: "Local session restored." }] });
    await app.chat.sendPrompt("Working locally");
    await app.chat.shouldShowAssistantReply("Local session restored.");
  } finally { await app.dispose(); }
});
