import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app.dispose(); });

test("opens Settings as a compact modal with only Pi Chat's version", async () => {
  await app.settings.open();

  await app.settings.shouldUseCompactModal();
  await app.settings.shouldShowOnlyChatVersion();
  await app.settings.shouldHaveNoBack();

  await app.settings.close();
});

test("returns to the same Home search after opening Settings", async () => {
  await app.settings.openFromSwitcher();
  await app.settings.shouldShowOnlyChatVersion();

  await app.settings.backToSwitcher();

  await app.settings.shouldRestoreSwitcher();
});

test("returns to the same session switcher after opening Settings", async () => {
  await app.inbox.create();
  await app.settings.openFromSwitcher();
  await app.settings.shouldUseCompactModal();
  await app.settings.shouldStayInSwitcherShell();

  await app.settings.backToSwitcher();

  await app.settings.shouldRestoreSwitcher();
  await app.settings.shouldStayInSwitcherShell();
});

test("uses consistent toggle sizes and even spacing in Settings", async () => {
  await app.browser.setViewport(390);
  await app.settings.open();

  await app.settings.shouldUseConsistentToggleSizes();
  await app.settings.shouldSpacePreferencesEvenly();
  await app.settings.shouldKeepToggleSizeWhenActivated();
});

test("scrolls to lower controls and the version without showing a scrollbar", async () => {
  await app.browser.setViewport(390, 350);
  await app.settings.open();

  await app.settings.shouldScrollToLowerControls();
});

test("fits Settings on a narrow screen without returning to a dismissed switcher", async () => {
  await app.browser.setViewport(390);
  await app.settings.openFromSwitcher();
  await app.settings.shouldShowOnlyChatVersion();

  await app.settings.close();
  await app.settings.open();

  await app.settings.shouldHaveNoBack();
});
