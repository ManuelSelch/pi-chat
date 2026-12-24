import { createServer, type Server } from "node:http";
import { launchPanelPlugin } from "./browser-panel-driver.js";
import type { AddressInfo } from "node:net";
import { expect, type Page } from "@playwright/test";

/** Real cross-origin preview server and sidebar interactions. */
export class BrowserPreviewDriver {
  private server?: Server;
  private origin = "";
  private loads = 0;
  private previousLoad: string | null = null;
  private menuLayout?: { y: number; height: number };

  constructor(private readonly page: Page) {}

  async prepare() {
    this.server = createServer((request, response) => {
      if (request.url === "/blocked") {
        response.writeHead(200, { "Content-Type": "text/html", "Content-Security-Policy": "frame-ancestors 'none'" });
        response.end("<h1>External only</h1>");
        return;
      }
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end(`<!doctype html><html><body data-load="${++this.loads}">
        <h1>${request.url === "/second" ? "Second preview" : "First preview"}</h1>
        <button id="increment">Clicked <span id="count">0</span></button>
        <form><label>Preview note <input name="note"></label></form>
        <output id="storage"></output>
        <script>
          localStorage.setItem("preview-storage", "available");
          document.getElementById("storage").textContent = localStorage.getItem("preview-storage");
          document.getElementById("increment").onclick = () => {
            const count = document.getElementById("count");
            count.textContent = Number(count.textContent) + 1;
          };
        </script>
        </body></html>`);
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(0, "127.0.0.1", resolve);
    });
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  private panel() { return this.page.getByRole("complementary", { name: "Side panel" }); }
  private frame() { return this.page.frameLocator('iframe[aria-label="Session preview"]'); }
  private address() { return this.page.getByRole("textbox", { name: "Preview URL" }); }
  private async edit() {
    const globe = this.panel().getByRole("button", { name: "Edit preview URL" });
    if (await globe.getAttribute("aria-expanded") !== "true") await globe.click();
    await expect(this.address()).toBeVisible();
  }

  async open() {
    if (!await this.panel().isVisible()) await this.page.getByRole("button", { name: "Toggle side panel" }).click();
    await launchPanelPlugin(this.page, "Browser");
  }
  async visit(which: "first" | "second" | "blocked") {
    await this.edit();
    await this.address().fill(this.origin + "/" + which);
    await this.address().press("Enter");
    await expect(this.address()).toHaveCount(0);
  }
  urlFor(which: "first" | "second") { return this.origin + "/" + which; }
  async editAddress(value: string) { await this.edit(); await this.address().fill(value); }
  async cancelAddress() {
    await this.address().press("Escape");
    await expect(this.address()).toHaveCount(0);
  }
  async shouldHaveAddress(value: string) {
    await this.edit();
    await expect(this.address()).toHaveValue(value);
    await this.cancelAddress();
  }
  async useNarrowViewport() {
    await this.page.setViewportSize({ width: 360, height: 800 });
    await expect(this.panel()).toHaveAttribute("data-stacked", "true");
    const close = this.page.getByRole("button", { name: "Close sessions", exact: true });
    if (await close.isVisible()) await close.click();
  }
  async dismissAddress() {
    await this.panel().getByRole("tab", { name: "Browser", exact: true }).click();
    await expect(this.address()).toHaveCount(0);
  }
  async shouldHaveMinimalHeader() {
    await expect(this.address()).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Go", exact: true })).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Clear preview" })).toHaveCount(0);
    await expect(this.panel().getByRole("link", { name: "Open preview externally" })).toHaveCount(0);
    for (const name of ["Edit preview URL", "Reload preview"]) {
      await expect.poll(async () => {
        const tab = await this.panel().getByRole("tab", { name: "Browser", exact: true }).boundingBox();
        const action = await this.panel().getByRole("button", { name }).boundingBox();
        return Math.abs(action!.y + action!.height / 2 - tab!.y - tab!.height / 2);
      }).toBeLessThan(3);
      const tab = await this.panel().getByRole("tab", { name: "Browser", exact: true }).boundingBox();
      const action = await this.panel().getByRole("button", { name }).boundingBox();
      const panel = await this.panel().boundingBox();
      expect(action!.x).toBeGreaterThanOrEqual(panel!.x);
      expect(action!.x + action!.width).toBeLessThanOrEqual(panel!.x + panel!.width);
      expect(action!.x).toBeGreaterThanOrEqual(tab!.x + tab!.width);
    }
  }
  async shouldFocusAddress() {
    await this.edit();
    await expect(this.address()).toBeFocused();
    expect(await this.address().evaluate((element: HTMLInputElement) => [element.selectionStart, element.selectionEnd])).toEqual([0, (await this.address().inputValue()).length]);
  }
  async shouldRejectAddress() {
    await this.address().press("Enter");
    await expect(this.page.getByText("Enter a full http:// or https:// preview URL.", { exact: true })).toBeVisible();
    await expect(this.address()).toBeVisible();
  }
  async shouldReturnFocusToGlobe() {
    await expect(this.panel().getByRole("button", { name: "Edit preview URL" })).toBeFocused();
    await expect(this.address()).toHaveCount(0);
  }
  async shouldShow(which: "first" | "second") {
    await expect(this.frame().getByRole("heading", { name: which === "first" ? "First preview" : "Second preview" })).toBeVisible();
    await expect(this.panel().locator("iframe")).toHaveAttribute("src", this.origin + "/" + which);
    await expect(this.frame().locator("#storage")).toHaveText("available");
    const box = await this.panel().locator("iframe").boundingBox();
    expect(box!.height).toBeGreaterThan(100);
    expect(box!.width).toBeGreaterThan(200);
  }
  async shouldBeInteractive() {
    await this.frame().getByRole("button", { name: "Clicked 0" }).click();
    await expect(this.frame().getByRole("button", { name: "Clicked 1" })).toBeVisible();
    await this.frame().getByRole("textbox", { name: "Preview note" }).fill("Inside the frame");
  }
  async shouldBeEmpty() {
    await expect(this.panel().getByText("Preview this session’s app")).toBeVisible();
    await expect(this.panel().locator("iframe")).toHaveCount(0);
    await this.shouldHaveAddress("");
  }
  async rememberMenuLayoutFromFiles() {
    await this.panel().getByRole("tab", { name: "Files", exact: true }).click();
    const box = await this.panel().getByRole("tab", { name: "Browser", exact: true }).boundingBox();
    expect(box).not.toBeNull();
    this.menuLayout = { y: box!.y, height: box!.height };
  }
  async shouldKeepMenuLayout() {
    expect(this.menuLayout).toBeDefined();
    const tab = this.panel().getByRole("tab", { name: "Browser", exact: true });
    await expect.poll(async () => {
      const box = await tab.boundingBox();
      return box && { y: box.y, height: box.height };
    }).toEqual(this.menuLayout);
    const headerBorder = await this.panel().getByRole("tablist").evaluate(element =>
      getComputedStyle(element.parentElement!).borderBottomWidth);
    expect(headerBorder).toBe("1px");
  }
  async switchTabs() {
    await this.panel().getByRole("tab", { name: "Files", exact: true }).click();
    await this.panel().getByRole("tab", { name: "Browser", exact: true }).click();
  }
  async close() { await this.page.getByRole("button", { name: "Toggle side panel" }).click(); }
  async reload() {
    this.previousLoad = await this.frame().locator("body").getAttribute("data-load");
    await this.panel().getByRole("button", { name: "Reload preview" }).click();
  }
  async shouldHaveReloaded() {
    await expect(this.frame().locator("body")).not.toHaveAttribute("data-load", this.previousLoad!);
    await expect(this.frame().getByRole("button", { name: "Clicked 0" })).toBeVisible();
  }

  async dispose() {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) => this.server!.close(error => error ? reject(error) : resolve()));
  }
}
