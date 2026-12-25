import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

let app: PiChatBrowserDriver;
test.beforeEach(async ({ page }) => {
  app = await PiChatBrowserDriver.start(page, {});
  await app.browser.setViewport(1024);
});
test.afterEach(async () => { await app.dispose(); });

for (const [width, colorScheme] of [[1024, "light"], [390, "dark"]] as const) {
  test(`matches the workspace header and spaces Settings below it at ${width}px in ${colorScheme} mode`, async () => {
    await app.browser.setViewport(width);
    await app.browser.setColorScheme(colorScheme);

    await app.settings.shouldMatchWorkspaceHeader();
    await app.settings.selectSection("Agent access");
    await app.settings.shouldSpaceContentBelowHeader(width < 640 ? "narrow" : "wide");
  });
}

test("opens a full Settings page with separate sections and only Pi Chat's version", async () => {
  await app.settings.open();

  await app.settings.shouldUseWorkspacePage();
  await app.settings.shouldShowOnlyChatVersion();
  await app.settings.selectSection("Plugins");
  await app.settings.shouldHighlightInsetSidebarRow("Plugins");
  await app.settings.selectSection("Agent access");
  await app.settings.shouldShowAgentAccessLocation();
  await app.settings.selectSection("Server");
  await app.settings.shouldUseDefaultEndpoint();

  await app.settings.back();
  await app.home.shouldBeVisible();
});

test("opening Settings focuses the page without highlighting Back, and Tab reaches Back", async () => {
  await app.settings.open();

  await app.settings.shouldFocusPage();
  await app.settings.tabToBack();
  await app.settings.selectSection("Plugins");
  await app.settings.shouldNotShowKeyboardOutline("Plugins");
});

test("can open the Settings URL directly and go back to Home", async () => {
  await app.settings.openDirect();
  await app.settings.shouldShowOnlyChatVersion();

  await app.settings.back();

  await app.home.shouldBeVisible();
});

test("returns to the same Quick Switcher opened from Home after Settings", async () => {
  await app.settings.openFromSwitcher();
  await app.settings.shouldShowOnlyChatVersion();

  await app.settings.back();

  await app.settings.shouldRestoreSwitcher();
});

test("returns to the same session switcher after opening Settings", async () => {
  await app.inbox.create();
  await app.settings.openFromSwitcher();

  await app.settings.back();

  await app.settings.shouldRestoreSwitcher();
});

test("preserves the active conversation, draft and selected file across Back and browser history", async () => {
  await app.browser.setViewport(1800);
  await app.files.prepareLinkedFiles();
  await app.sessions.create({ responses: [{ prompt: "Open the file", reply: app.files.linkedFileReply() }] });
  await app.chat.sendPrompt("Open the file");
  await app.files.followTranscriptLink("Source line");
  await app.chat.editDraft("Keep this draft");

  await app.settings.open();
  await app.settings.selectSection("Plugins");
  await app.settings.back();

  await app.chat.shouldHaveDraft("Keep this draft");
  await app.files.shouldShowLineTarget("src/main.ts", 2);

  await app.settings.browserForward();
  await app.settings.browserBack();

  await app.chat.shouldHaveDraft("Keep this draft");
  await app.files.shouldShowLineTarget("src/main.ts", 2);
});

test("retains an unsaved endpoint while switching sections", async () => {
  await app.settings.open();
  await app.settings.editEndpoint("page");
  await app.settings.selectSection("Plugins");

  await app.settings.shouldKeepUnsavedEndpoint();
});

test("uses consistent toggle sizes and even spacing in narrow Settings", async () => {
  await app.browser.setViewport(390);
  await app.settings.open();

  await app.settings.shouldUseWorkspacePage();
  await app.settings.shouldUseConsistentToggleSizes();
  await app.settings.shouldSpacePreferencesEvenly();
  await app.settings.shouldKeepToggleSizeWhenActivated();
});

test("scrolls to lower controls on short screens", async () => {
  await app.browser.setViewport(390, 350);
  await app.settings.open();

  await app.settings.shouldScrollToLowerControls();
});

test("dismissing Settings does not restore a previous switcher", async () => {
  await app.inbox.create();
  await app.settings.openFromSwitcher();
  await app.settings.close();

  await app.settings.open();
  await app.settings.back();
  await app.settings.shouldNotRestoreSwitcher();
});
