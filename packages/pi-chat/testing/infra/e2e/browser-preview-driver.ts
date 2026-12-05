import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, type Page } from "@playwright/test";

/** Real cross-origin preview server and sidebar interactions. */
export class BrowserPreviewDriver {
  private server?: Server;
  private origin = "";
  private loads = 0;
  private previousLoad: string | null = null;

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
  private frame() { return this.page.frameLocator('iframe[title="Session preview"]'); }
  private address() { return this.panel().getByRole("textbox", { name: "Preview URL" }); }

  async open() {
    if (!await this.panel().isVisible()) await this.page.getByRole("button", { name: "Toggle side panel" }).click();
    await this.panel().getByRole("tab", { name: "Browser", exact: true }).click();
  }
  async visit(which: "first" | "second" | "blocked") {
    await this.address().fill(this.origin + "/" + which);
    await this.address().press("Enter");
  }
  urlFor(which: "first" | "second") { return this.origin + "/" + which; }
  async editAddress(value: string) { await this.address().fill(value); }
  async shouldHaveAddress(value: string) { await expect(this.address()).toHaveValue(value); }
  async shouldShow(which: "first" | "second") {
    await expect(this.frame().getByRole("heading", { name: which === "first" ? "First preview" : "Second preview" })).toBeVisible();
    await expect(this.panel().getByRole("link", { name: "Open preview externally" })).toHaveAttribute("href", this.origin + "/" + which);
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
    await expect(this.address()).toHaveValue("");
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
  async shouldOpenExternally(which: "first" | "second" | "blocked") {
    const popupPromise = this.page.waitForEvent("popup");
    await this.panel().getByRole("link", { name: "Open preview externally" }).click();
    const popup = await popupPromise;
    try {
      await expect(popup).toHaveURL(this.origin + "/" + which);
      await expect(popup.getByRole("heading")).toBeVisible();
    } finally { await popup.close(); }
  }
  async shouldOfferEmbeddingFallback() {
    await expect(this.panel().getByText(/Trusted previews only/)).toHaveCount(0);
    await expect(this.panel().getByRole("link", { name: "Open preview externally" })).toBeVisible();
  }
  async clear() { await this.panel().getByRole("button", { name: "Clear preview" }).click(); }

  async dispose() {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) => this.server!.close(error => error ? reject(error) : resolve()));
  }
}
