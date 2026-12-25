import { chromium, type Browser, type Page } from "@playwright/test";
import { afterEach, beforeEach, expect, it } from "vitest";
import { BrowserChatDriver } from "../../infra/e2e/browser-chat-driver.js";

let browser: Browser;
let page: Page;
beforeEach(async () => { browser = await chromium.launch(); page = await browser.newPage(); });
afterEach(async () => { await browser?.close(); });

it("waits for submission readiness before pressing Enter, then submits once", async () => {
  await page.setContent('<textarea aria-label="Message Pi" onkeydown="if(event.key===\'Enter\') document.body.dataset.enterCount=String(Number(document.body.dataset.enterCount||0)+1)"></textarea><button aria-label="Send message" disabled>Send</button>');
  const driver = new BrowserChatDriver(page, page.getByRole("textbox", { name: "Message Pi" }));

  const sending = driver.sendPrompt("Keep the prompt until ready");
  await expect.poll(() => page.getByRole("textbox", { name: "Message Pi" }).inputValue()).toBe("Keep the prompt until ready");
  expect(await page.locator("body").getAttribute("data-enter-count")).toBeNull();
  await page.getByRole("button", { name: "Send message" }).evaluate(button => { (button as HTMLButtonElement).disabled = false; });
  await sending;

  expect(await page.locator("body").getAttribute("data-enter-count")).toBe("1");
});
