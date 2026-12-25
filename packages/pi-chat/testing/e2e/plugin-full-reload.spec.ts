import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";
import { PluginRebuildFixture } from "../infra/e2e/plugin-rebuild-fixture.js";

test("refreshes the Token Usage host and Activity UI during the same run and restores the pair after a failed UI activation", async ({ page }) => {
  const plugin = new PluginRebuildFixture();
  const app = await PiChatBrowserDriver.start(page, { pluginRebuild: plugin });
  try {
    const session = await app.sessions.create({ responses: [
      { prompt: "Get ready", reply: "Ready to start" },
      { prompt: "Start working", reply: "Original run finished", hold: true },
    ] });
    await app.chat.sendPrompt("Get ready");
    await app.chat.shouldShowAssistantReply("Ready to start");
    await app.sessions.rememberSavedSessions();
    await app.chat.sendPrompt("Start working");
    await app.chat.shouldBeSteering();
    await app.chat.editDraft("Keep this unsent draft");
    await plugin.changeActivity();

    await app.settings.open();
    await app.settings.rebuildPlugin("Token Usage");
    await app.settings.shouldShowPluginRebuilt("Token Usage");
    await app.settings.close();

    await app.sessions.shouldBeSelected(session);
    await app.chat.shouldHaveDraft("Keep this unsent draft");
    await app.chat.shouldBeSteering();
    await app.panel.toggle();
    await app.panel.openPlugin("Activity");
    await plugin.shouldShowMatchingActivity(page);

    await plugin.breakBrowserActivation();
    await app.settings.open();
    await app.settings.rebuildPlugin("Token Usage");
    await app.settings.shouldShowPluginWebRollback();
    await app.settings.close();

    await app.sessions.shouldBeSelected(session);
    await app.chat.shouldHaveDraft("Keep this unsent draft");
    await app.chat.shouldBeSteering();
    await app.panel.openPlugin("Activity");
    await plugin.shouldShowMatchingActivity(page);
    await app.sessions.releaseResponse(session);
    await app.chat.shouldShowAssistantReply("Original run finished");
  } finally { await app.dispose(); }
});
