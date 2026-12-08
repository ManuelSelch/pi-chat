import { test } from "../infra/e2e/coverage/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("Browser keeps each session’s preview and chat draft through panel and session navigation", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    const first = await app.sessions.create({ responses: [] });
    await app.chat.editDraft("Keep my chat draft");
    await app.preview.open();
    await app.preview.shouldBeEmpty();
    await app.preview.rememberMenuLayoutFromFiles();
    await app.preview.open();
    await app.preview.shouldKeepMenuLayout();
    await app.preview.visit("first");
    await app.preview.shouldKeepMenuLayout();
    await app.preview.shouldShow("first");
    await app.preview.shouldBeInteractive();
    await app.preview.editAddress("Unsubmitted address");
    await app.preview.cancelAddress();

    const second = await app.sessions.create({ responses: [] });
    await app.preview.open();
    await app.preview.shouldBeEmpty();
    await app.preview.visit("second");
    await app.preview.shouldShow("second");
    await app.preview.switchTabs();
    await app.preview.shouldShow("second");
    await app.preview.close();
    await app.preview.open();
    await app.preview.shouldShow("second");

    await app.sessions.switchTo(first);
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
    await app.preview.shouldShow("second");
  } finally { await app.dispose(); }
});

test("Browser edits addresses on demand, validates Enter and cancels with Escape", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.open();
    await app.preview.visit("first");
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.shouldFocusAddress();
    await app.preview.editAddress("invalid");
    await app.preview.shouldRejectAddress();
    await app.preview.shouldShow("first");
    await app.preview.cancelAddress();
    await app.preview.shouldReturnFocusToGlobe();
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.preview.editAddress("cancel on outside click");
    await app.preview.dismissAddress();
    await app.preview.shouldHaveAddress(app.preview.urlFor("first"));
    await app.preview.useNarrowViewport();
    await app.preview.rememberMenuLayoutFromFiles();
    await app.preview.open();
    await app.preview.shouldKeepMenuLayout();
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.shouldFocusAddress();
    await app.preview.cancelAddress();
  } finally { await app.dispose(); }
});

for (const layout of ["docked", "composer"] as const) {
  test(`opens a ${layout} widget link in the session's Browser sidebar`, async ({ page }) => {
    const app = await PiChatBrowserDriver.start(page);
    try {
      await app.widgets.useLayout(layout);
      await app.preview.prepare();
      const first = await app.sessions.create({ responses: [] });
      await app.chat.editDraft("Keep my chat draft");
      await app.widgets.named("Preview").showHyperlink("Frontend", app.preview.urlFor("first"));
      await app.widgets.shouldUseLayout(layout);

      await app.widgets.named("Preview").openInSidebar();

      await app.preview.shouldShow("first");
      await app.preview.shouldBeInteractive();
      await app.preview.close();
      await app.widgets.named("Preview").shouldOpenLinkInNewTab("Frontend", app.preview.urlFor("first"));

      await app.sessions.create({ responses: [] });
      await app.preview.open();
      await app.preview.shouldBeEmpty();
      await app.preview.visit("second");
      await app.preview.shouldShow("second");

      await app.sessions.switchTo(first);
      await app.panel.shouldBeClosed();
      await app.preview.open();
      await app.preview.shouldShow("first");
      await app.preview.close();
      await app.chat.shouldHaveDraft("Keep my chat draft");
    } finally { await app.dispose(); }
  });
}

test("Browser navigation stays available for sites that prohibit embedding", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page);
  try {
    await app.preview.prepare();
    await app.sessions.create({ responses: [] });
    await app.preview.open();
    await app.preview.visit("blocked");
    await app.preview.shouldHaveMinimalHeader();
    await app.preview.visit("first");
    await app.preview.shouldShow("first");
  } finally { await app.dispose(); }
});
