import { test } from "../infra/e2e/coverage/fixtures.js";
import type { BrowserSessionHandle } from "../infra/e2e/browser-sessions-driver.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test.describe("widget grid above the composer", () => {
  let app: PiChatBrowserDriver;
  test.beforeEach(async ({ page }) => {
    app = await PiChatBrowserDriver.start(page, {});
    await app.widgets.useLayout("composer");
    await app.sessions.create({ responses: [] });
    await app.inbox.close();
  });
  test.afterEach(async () => { await app?.dispose(); });

  test("packs three panels as two cards and a full-width last card", async () => {
    await app.widgets.named("git").show("pi-chat · main ⇡2\nmain ↑5\n✓ 2 branches");
    await app.widgets.named("pipeline").show("● Local 0/4 · stale\n⚠ build stale\n› e2e running\n✕ e2e failed\n○ sonar skipped");
    await app.widgets.named("cleanup").show("Cleanup 3/4 · Removing feat/settings-features · 19s");
    await app.widgets.shouldShowCards(["git", "pipeline", "cleanup"]);

    // Two cards share the first row and stay bottom-aligned; the odd card
    // starts a new row and spans it instead of leaving half the row empty.
    await app.widgets.shouldAlignCardBottoms(["git", "pipeline"]);
    await app.widgets.shouldBeginBelow("cleanup", "git");
    await app.widgets.shouldSpanFullRow("cleanup");
    await app.widgets.shouldPackAtMostTwoPerRow();
  });
});

for (const layout of ["docked", "composer"] as const) {
  test.describe(`${layout} widgets`, () => {
    let app: PiChatBrowserDriver;
    let session: BrowserSessionHandle;
    test.beforeEach(async ({ page }) => {
      app = await PiChatBrowserDriver.start(page, {});
      await app.widgets.useLayout(layout);
      session = await app.sessions.create({ responses: [] });
    });
    test.afterEach(async () => { await app?.dispose(); });

    test("retains text and decorations through color-only updates, reload and clearing", async () => {
      const widget = app.widgets.named("status");
      const styles = ["bold", "italic", "underline", "strikethrough"] as const;

      await widget.show("Status", { color: "success", styles });
      await widget.shouldHaveText("Status");
      await widget.shouldHaveColor("success");
      await widget.shouldHaveStyles(styles);
      await app.widgets.shouldUseLayout(layout);

      await app.browser.reload();
      await app.sessions.switchTo(session);
      await widget.shouldHaveText("Status");
      await widget.shouldHaveColor("success");
      await widget.shouldHaveStyles(styles);

      await widget.updateStyle({ color: "error" });
      await widget.shouldHaveText("Status");
      await widget.shouldHaveColor("error");
      await widget.shouldHaveStyles(styles);

      await widget.updateStyle({ styles: [] });
      await widget.shouldHaveColor("error");
      await widget.shouldHaveStyles([]);
      await widget.clear();
      await widget.shouldBeAbsent();
    });

    test("opens an OSC 8 hyperlink destination in a new tab", async () => {
      const widget = app.widgets.named("preview");
      const url = "https://widget-link.testing/frontend";

      await widget.showHyperlink("Frontend", url);
      await widget.shouldHaveText("Frontend");
      await app.widgets.shouldUseLayout(layout);
      await widget.shouldOpenLinkInNewTab("Frontend", url);
    });

    test("preserves multiline text and wraps without interpreting Markdown or HTML", async () => {
      const widget = app.widgets.named("details");
      const text = 'first\n  second 😀\n\n[Frontend](https://example.com)\n<img src=x onerror="alert(1)">\n' + "longword".repeat(30);

      await widget.show(text, { color: [12, 34, 56] });
      await widget.shouldHaveText(text);
      await widget.shouldHaveColor([12, 34, 56]);
      await widget.shouldWrapText();
      await widget.shouldContainNoMarkupOrLinks();
      await app.widgets.shouldUseLayout(layout);
    });
  });
}
