import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

for (const mode of ["light", "dark"] as const) {
  test.describe(`System ${mode} appearance`, () => {
    test.use({ colorScheme: mode });
    let app: PiChatBrowserDriver;
    test.beforeEach(async ({ page }) => {
      app = await PiChatBrowserDriver.start(page, { probeThemeReconnect: true });
    });
    test.afterEach(async () => { await app?.dispose(); });

    test("first visit and Settings portal follow the system", async () => {
      await app.theme.shouldFollowSystemAppearance(mode);

      await app.settings.open();

      await app.theme.shouldThemePortalForSystemAppearance(mode);
    });

    test("live system changes recolor the open portal without losing the session", async () => {
      const session = await app.sessions.create({ responses: [] });
      await app.settings.open();

      const next = mode === "light" ? "dark" : "light";
      await app.theme.setSystemAppearance(next);

      await app.theme.shouldFollowSystemAppearance(next);
      await app.theme.shouldThemePortalForSystemAppearance(next);
      await app.settings.close();
      await app.sessions.switchTo(session);
      await app.waitUntilReady();
      await app.chat.editDraft("Check primary button contrast");
      await app.theme.shouldThemeSendButtonForSystemAppearance(next);

      await app.theme.setSystemAppearance(mode);

      await app.theme.shouldFollowSystemAppearance(mode);
      await app.theme.shouldThemeSendButtonForSystemAppearance(mode);
    });

    test("conflicting saved appearance cannot override the system after reload or reconnect", async () => {
      const session = await app.sessions.create({ responses: [] });
      await app.theme.rememberConflictingAppearance(mode);

      await app.browser.reload();
      await app.sessions.switchTo(session);

      await app.theme.shouldFollowSystemAppearance(mode);

      await app.theme.reconnect();

      await app.theme.shouldFollowSystemAppearance(mode);
      await app.waitUntilReady();
    });
  });
}
