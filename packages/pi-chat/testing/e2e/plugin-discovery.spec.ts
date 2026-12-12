import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("discovers a new plugin as disabled, then enables and reloads it from Settings", async ({ page }) => {
  let configured = false;
  const app = await PiChatBrowserDriver.start(page, { discoverPlugins: async () => configured ? [{
    id: "local-example", name: "Local example", description: "Local host plugin", host: true, web: false, defaultEnabled: false,
    load: async () => ({ createPlugin: () => ({ plugin: { id: "local-example", host: () => ({ setup() {} }) }, rpcContracts: [] }) }),
  }] : [] });
  try {
    await app.settings.open();
    await app.settings.shouldNotListPlugin("Local example");
    configured = true;

    await app.settings.rescanPlugins();
    await app.settings.shouldHavePluginEnabled("Local example", false);
    await app.settings.setPluginEnabled("Local example", true);
    await app.settings.reloadPlugin("Local example");
  } finally { await app.dispose(); }
});
