import { createServer, type Server } from "node:http";
import { launchPanelPlugin } from "./browser-panel-driver.js";
import type { AddressInfo } from "node:net";
import { expect, type Page } from "@playwright/test";

type PreviewPage = "first" | "second" | "blocked" | "plain";
type PreviewAction = "Reload" | "Edit URL…" | "Open externally" | "Remove preview";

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
      if (request.url === "/plain") {
        response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Plain-text dashboard");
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
  private tabs() { return this.panel().getByRole("tablist", { name: "Panel views", exact: true }); }
  private tab(name: string) { return this.tabs().getByRole("tab", { name, exact: true }); }
  private selectedTab() { return this.tabs().getByRole("tab", { selected: true }); }
  private launcher() { return this.panel().getByRole("button", { name: "Open plugin tab", exact: true }); }
  private actions() { return this.panel().getByRole("button", { name: "Preview actions", exact: true }); }
  private menuItem(name: string) { return this.page.getByRole("menuitem", { name, exact: true }); }
  private iframe() { return this.panel().locator("iframe:visible"); }
  private frame() { return this.iframe().contentFrame(); }
  private address() { return this.page.getByRole("textbox", { name: "Preview URL" }); }
  private async action(name: PreviewAction) {
    await this.actions().click();
    await this.menuItem(name).click();
  }
  private async edit() {
    if (!await this.address().isVisible()) await this.action("Edit URL…");
    await expect(this.address()).toBeVisible();
  }
  private async submitAddress(url: string) {
    await this.address().fill(url);
    await this.address().press("Enter");
    await expect(this.address()).toHaveCount(0);
  }

  async openSidebar() {
    if (!await this.panel().isVisible()) await this.page.getByRole("button", { name: "Toggle side panel" }).click();
    await expect(this.panel()).toBeVisible();
  }
  async shouldHaveClosedSidebar() { await expect(this.panel()).toBeHidden(); }
  async openUrl(which: PreviewPage) { await this.openAddress(this.urlFor(which)); }
  async shouldShowPlainTextWithoutForcedBackground() {
    await expect(this.frame().getByText("Plain-text dashboard")).toBeVisible();
    await expect(this.iframe()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
  async openAddress(url: string) {
    await this.openSidebar();
    await launchPanelPlugin(this.page, "Open URL…");
    await expect(this.address()).toHaveValue("");
    await this.submitAddress(url);
    await this.shouldSelect(new URL(url).host);
  }
  async changeUrl(which: PreviewPage) {
    await this.edit();
    await this.submitAddress(this.urlFor(which));
    await this.shouldSelect(this.nameFor(which));
  }
  urlFor(which: PreviewPage) {
    const url = new URL(which, this.origin);
    if (which === "second") url.hostname = "localhost";
    return url.href;
  }
  async select(name: string) {
    await this.tab(name).click();
    await this.shouldSelect(name);
  }
  async shouldSelect(name: string) {
    await expect(this.tab(name)).toHaveAttribute("aria-selected", "true");
  }
  nameFor(which: PreviewPage) { return new URL(this.urlFor(which)).host; }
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
    await this.selectedTab().click();
    await expect(this.address()).toHaveCount(0);
  }
  async shouldHaveMinimalHeader() {
    await expect(this.address()).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Go", exact: true })).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Clear preview" })).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Edit preview URL" })).toHaveCount(0);
    await expect(this.panel().getByRole("button", { name: "Reload preview" })).toHaveCount(0);
    await expect(this.panel().getByRole("link", { name: "Open preview externally" })).toHaveCount(0);
    await expect(this.actions()).toBeVisible();
    await expect.poll(async () => {
      const tab = await this.selectedTab().boundingBox();
      const action = await this.actions().boundingBox();
      if (!tab || !action) return Infinity;
      return Math.abs(action.y + action.height / 2 - tab.y - tab.height / 2);
    }).toBeLessThan(3);
    await expect(this.actions()).toBeInViewport({ ratio: 1 });
    const tab = await this.selectedTab().boundingBox();
    const action = await this.actions().boundingBox();
    const panel = await this.panel().boundingBox();
    expect(action!.x).toBeGreaterThanOrEqual(panel!.x);
    expect(action!.x).toBeGreaterThanOrEqual(tab!.x + tab!.width);
    expect(action!.x + action!.width).toBeLessThanOrEqual(panel!.x + panel!.width);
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
  async shouldReturnFocusToActions() {
    await expect(this.actions()).toBeFocused();
    await expect(this.address()).toHaveCount(0);
  }
  async shouldShow(which: Exclude<PreviewPage, "blocked">) {
    await expect(this.frame().getByRole("heading", { name: which === "first" ? "First preview" : "Second preview" })).toBeVisible();
    await this.shouldSelect(this.nameFor(which));
    await expect(this.iframe()).toHaveAttribute("title", this.nameFor(which));
    await expect(this.iframe()).toHaveAttribute("src", this.urlFor(which));
    await expect(this.iframe()).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads");
    await expect(this.iframe()).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(this.frame().locator("#storage")).toHaveText("available");
    const box = await this.iframe().boundingBox();
    expect(box!.height).toBeGreaterThan(100);
    expect(box!.width).toBeGreaterThan(200);
  }
  async shouldBeInteractive(note = "Inside the frame") {
    await this.frame().getByRole("button", { name: "Clicked 0", exact: true }).click();
    await expect(this.frame().getByRole("button", { name: "Clicked 1", exact: true })).toBeVisible();
    await this.frame().getByRole("textbox", { name: "Preview note" }).fill(note);
  }
  async shouldKeepFrameState(note: string) {
    await expect(this.frame().getByRole("button", { name: "Clicked 1", exact: true })).toBeVisible();
    await expect(this.frame().getByRole("textbox", { name: "Preview note" })).toHaveValue(note);
  }
  async shouldHaveNoPreview() {
    await expect(this.tab("Browser")).toHaveCount(0);
    await expect(this.iframe()).toHaveCount(0);
    await expect(this.actions()).toHaveCount(0);
  }
  async rememberMenuLayoutFromFiles() {
    await this.select("Files");
    const box = await this.launcher().boundingBox();
    expect(box).not.toBeNull();
    this.menuLayout = { y: box!.y, height: box!.height };
  }
  async shouldKeepMenuLayout() {
    await expect(this.panel().getByRole("button",{name:/^(Show|Hide) file tree$/})).toHaveCount(0);
    expect(this.menuLayout).toBeDefined();
    await expect.poll(async () => {
      const box = await this.launcher().boundingBox();
      return box && { y: box.y, height: box.height };
    }).toEqual(this.menuLayout);
    const headerBorder = await this.tabs().evaluate(element =>
      getComputedStyle(element.parentElement!).borderBottomWidth);
    expect(headerBorder).toBe("1px");
  }
  async closeSidebar() { await this.page.getByRole("button", { name: "Toggle side panel" }).click(); }
  async closeTab(name: string) {
    await this.tabs().getByRole("button", { name: `Close ${name}`, exact: true }).click();
    await expect(this.tab(name)).toHaveCount(0);
  }
  async reopenTab(name: string) {
    await launchPanelPlugin(this.page, name);
    await this.shouldSelect(name);
  }
  async removeTab(name: string) {
    await this.shouldSelect(name);
    await this.actions().click();
    await expect(this.menuItem("Stop preview")).toHaveCount(0);
    await this.menuItem("Remove preview").click();
    await expect(this.tab(name)).toHaveCount(0);
  }
  async shouldNotOfferTab(name: string) {
    await this.launcher().click();
    await expect(this.menuItem("Open URL…")).toBeVisible();
    await expect(this.menuItem(name)).toHaveCount(0);
    await this.launcher().click();
  }
  async shouldOpenExternally(which: PreviewPage) {
    await this.actions().click();
    const [popup] = await Promise.all([
      this.page.waitForEvent("popup"),
      this.menuItem("Open externally").click(),
    ]);
    try {
      await expect(popup).toHaveURL(this.urlFor(which));
    } finally { await popup.close(); }
  }
  async reload() {
    this.previousLoad = await this.frame().locator("body").getAttribute("data-load");
    await this.action("Reload");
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
