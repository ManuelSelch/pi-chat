import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => { app = await PiChatBrowserDriver.start(page); });
test.afterEach(async () => { await app.dispose(); });

test("lists disabled plugins and restores server and browser preferences after restart", async () => {
  await app.settings.open();
  await app.settings.shouldHavePluginEnabled("Follow-up Review", false);
  await app.settings.disableAllPlugins();
  await app.settings.close();

  await app.restartBackend();

  await app.settings.open();
  await app.settings.shouldHavePluginEnabled("Folder Opening", false);
  await app.settings.shouldHavePluginEnabled("Previews", false);
  await app.settings.shouldHavePluginEnabled("Chimes", false);
  await app.settings.setPluginEnabled("Folder Opening", true);
  await app.settings.setPluginEnabled("Previews", true);
  await app.settings.setPluginEnabled("Chimes", true);
  await app.settings.reloadPlugin("Folder Opening");
  await app.settings.reloadPlugin("Previews");
  await app.settings.reloadPlugin("Chimes");
});

test("protects unsent attachment work from local teardown", async () => {
  await app.inbox.create();
  await app.attachments.chooseImage();

  await app.settings.open();
  await app.settings.shouldBlockPluginDraft("Attachments");
  await app.settings.close();

  await app.attachments.shouldHaveReadyImages(1);
});
