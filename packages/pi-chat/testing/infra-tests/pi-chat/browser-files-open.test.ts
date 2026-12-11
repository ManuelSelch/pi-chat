import { chromium, type Browser, type Page } from "@playwright/test";
import { afterEach, beforeEach, expect, it } from "vitest";
import { BrowserFilesDriver } from "../../infra/e2e/browser-files-driver.js";

let browser: Browser;
let page: Page;
beforeEach(async () => { browser = await chromium.launch(); page = await browser.newPage(); });
afterEach(async () => { await browser?.close(); });

for (const initiallyOpen of [false, true]) {
  it(`Files.open selects Files without closing an ${initiallyOpen ? "open" : "initially closed"} shared panel`, async () => {
    await page.setContent(`<button aria-label="Toggle side panel" aria-expanded="${initiallyOpen}" onclick="const panel=document.querySelector('aside'); panel.hidden=!panel.hidden; this.setAttribute('aria-expanded', String(!panel.hidden));">Panel</button><aside ${initiallyOpen ? "" : "hidden"}><button role="tab" aria-selected="false" onclick="this.setAttribute('aria-selected','true')">Files</button><nav aria-label="Project files">Source files</nav></aside>`);
    const driver = new BrowserFilesDriver(page, "/unused-test-project");

    await driver.open();

    expect(await page.getByRole("button", { name: "Toggle side panel" }).getAttribute("aria-expanded")).toBe("true");
    expect(await page.getByRole("tab", { name: "Files" }).getAttribute("aria-selected")).toBe("true");
  });
}
