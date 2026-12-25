import { test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("keeps each session’s preview and chat draft through panel and session navigation", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    const first = await app.sessions.create({ responses: [] });
    await app.chat.editDraft("Keep my chat draft");
    await app.preview.openSidebar();
    await app.preview.shouldHaveNoPreview();
    await app.preview.rememberMenuLayoutFromFiles();

    await app.preview.openUrl("first");
    const firstTab = app.preview.nameFor("first");
    await app.preview.shouldKeepMenuLayout();
    await app.preview.shouldShow("first");
    await app.preview.shouldBeInteractive();
    await app.preview.editAddress("Unsubmitted address");
    await app.preview.cancelAddress();

    const second = await app.sessions.create({ responses: [] });
    await app.preview.openSidebar();
    await app.preview.shouldHaveNoPreview();
    await app.preview.shouldNotOfferTab(firstTab);
    await app.preview.openUrl("second");
    const secondTab = app.preview.nameFor("second");
    await app.preview.shouldShow("second");
    await app.preview.select("Files");
    await app.preview.select(secondTab);
    await app.preview.shouldShow("second");
    await app.preview.closeSidebar();
    await app.preview.openSidebar();
    await app.preview.shouldShow("second");

    await app.sessions.switchTo(first);
    await app.preview.shouldSelect(firstTab);
    await app.preview.shouldShow("first");
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.chat.shouldHaveDraft("Keep my chat draft");
    await app.preview.shouldBeInteractive();
    await app.panel.expand();
    await app.preview.shouldShow("first");
    await app.panel.restore();
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.preview.reload();
    await app.preview.shouldHaveReloaded();
    await app.preview.shouldHaveMinimalHeader();

    await app.sessions.switchTo(second);
    await app.preview.shouldSelect(secondTab);
    await app.preview.shouldShow("second");
  } finally { await app.dispose(); }
});

test("leaves the plain-text iframe background transparent in both appearances", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("plain");
    for (const mode of ["light", "dark"] as const) {
      await app.theme.setSystemAppearance(mode);
      await app.theme.shouldFollowSystemAppearance(mode);
      await app.preview.shouldShowPlainTextWithoutForcedBackground();
    }
  } finally { await app.dispose(); }
});

test("switches between named manual previews without resetting either iframe", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("first");
    const first = app.preview.nameFor("first");
    await app.preview.shouldShow("first");
    await app.preview.shouldBeInteractive("First note");

    await app.preview.openUrl("second");
    const second = app.preview.nameFor("second");
    await app.preview.shouldShow("second");
    await app.preview.shouldBeInteractive("Second note");

    await app.preview.select(first);
    await app.preview.shouldShow("first");
    await app.preview.shouldKeepFrameState("First note");
    await app.preview.select(second);
    await app.preview.shouldShow("second");
    await app.preview.shouldKeepFrameState("Second note");
  } finally { await app.dispose(); }
});

test("hides the sidebar after the last preview closes and still offers it on reopen", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("first");
    const first = app.preview.nameFor("first");
    await app.preview.closeTab(first);
    await app.preview.shouldHaveClosedSidebar();
    await app.preview.openSidebar();
    await app.preview.reopenTab(first);
    await app.preview.shouldShow("first");
  } finally { await app.dispose(); }
});

test("reopens a closed manual preview from +, but no longer offers a removed preview", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("first");
    const first = app.preview.nameFor("first");
    await app.preview.openUrl("second");
    const second = app.preview.nameFor("second");

    await app.preview.closeTab(second);
    await app.preview.select(first);
    await app.preview.shouldShow("first");
    await app.preview.reopenTab(second);
    await app.preview.shouldShow("second");

    await app.preview.removeTab(second);
    await app.preview.shouldNotOfferTab(second);
    await app.preview.select(first);
    await app.preview.shouldShow("first");
  } finally { await app.dispose(); }
});

test("edits preview URLs on demand, validates Enter and cancels with Escape", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("first");
    const first = app.preview.nameFor("first");
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.shouldFocusAddress();
    await app.preview.editAddress("invalid");
    await app.preview.shouldRejectAddress();
    await app.preview.shouldShow("first");
    await app.preview.cancelAddress();
    await app.preview.shouldReturnFocusToActions();
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.preview.editAddress("cancel on outside click");
    await app.preview.dismissAddress();
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.preview.useNarrowViewport();
    await app.preview.rememberMenuLayoutFromFiles();
    await app.preview.select(first);
    await app.preview.shouldKeepMenuLayout();
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.shouldFocusAddress();
    await app.preview.cancelAddress();
  } finally { await app.dispose(); }
});

for (const layout of ["docked", "composer"] as const) {
  test(`opens a ${layout} widget link as a named preview in the session’s sidebar`, async ({ page }) => {
    const app = await PiChatBrowserDriver.start(page);
    try {
      await app.widgets.useLayout(layout);
      await app.preview.prepare();
      const first = await app.sessions.create({ responses: [] });
      await app.chat.editDraft("Keep my chat draft");
      await app.widgets.named("Preview").showHyperlink("Frontend", app.preview.urlFor("first"));
      await app.widgets.shouldUseLayout(layout);

      await app.widgets.named("Preview").openInSidebar();

      const firstTab = app.preview.nameFor("first");
      await app.preview.shouldShow("first");
      await app.preview.shouldBeInteractive();
      await app.preview.closeSidebar();
      await app.widgets.shouldShowOnly("Preview");
      await app.widgets.named("Preview").shouldOpenLinkInNewTab("Frontend", app.preview.urlFor("first"));

      await app.sessions.create({ responses: [] });
      await app.preview.openSidebar();
      await app.preview.shouldHaveNoPreview();
      await app.preview.shouldNotOfferTab(firstTab);
      await app.preview.openUrl("second");
      await app.preview.shouldShow("second");

      await app.sessions.switchTo(first);
      await app.panel.shouldBeClosed();
      await app.preview.openSidebar();
      await app.preview.shouldSelect(firstTab);
      await app.preview.shouldShow("first");
      await app.preview.closeSidebar();
      await app.chat.shouldHaveDraft("Keep my chat draft");
    } finally { await app.dispose(); }
  });
}

test("preview navigation stays available for sites that prohibit embedding", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.openUrl("blocked");
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.shouldOpenExternally("blocked");
    await app.preview.changeUrl("first");
    await app.preview.shouldShow("first");
  } finally { await app.dispose(); }
});
