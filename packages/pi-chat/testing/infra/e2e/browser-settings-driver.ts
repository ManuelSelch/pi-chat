import { expect, type Locator, type Page } from "@playwright/test";
import { pageCoverage } from "./coverage/browser-coverage.js";

export class BrowserSettingsDriver {
  private readonly panel: Locator;
  private readonly socketErrors: string[] = [];

  constructor(private readonly page: Page) {
    page.on("websocket", socket => socket.on("socketerror", error => this.socketErrors.push(error)));
    this.panel = page.getByRole("dialog", { name: "Settings", exact: true });
  }

  async open(): Promise<void> {
    if (!await this.page.getByRole("button", { name: "Settings", exact: true }).isVisible()) await this.page.getByRole("button", { name: "Sessions", exact: true }).click();
    await this.page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(this.panel).toBeVisible();
  }

  async shouldOmitSessionControls(): Promise<void> {
    await expect(this.panel.getByRole("group", { name: "Session", exact: true })).toHaveCount(0);
    for (const name of ["Model", "Thinking level"])
      await expect(this.panel.getByLabel(name, { exact: true })).toHaveCount(0);
    await expect(this.panel.getByRole("button", { name: /^Compact/ })).toHaveCount(0);
  }

  async shouldOmitRetiredPreferences(): Promise<void> {
    for (const name of ["Show open sessions in sidebar", "Show folder path in projects panel", "Hide archived sessions"])
      await expect(this.panel.getByRole("switch", { name, exact: true })).toHaveCount(0);
  }
  private endpoint(mode: "page" | "unreachable" | "other-host"): string {
    const url = new URL(this.page.url());
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = mode === "unreachable" ? "/not-a-websocket" : "/ws";
    url.search = mode === "page" ? "?endpoint-test=remembered" : "";
    if (mode === "other-host") url.hostname = "localhost";
    return url.href;
  }

  /** Mirrors the app's page-derived default endpoint, which now pre-fills the field. */
  private defaultEndpoint(): string {
    const url = new URL(this.page.url());
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = "/ws";
    return url.href;
  }

  async editEndpoint(mode: "page" | "unreachable" | "other-host"): Promise<void> {
    await this.panel.getByRole("textbox", { name: "WebSocket endpoint" }).fill(this.endpoint(mode));
  }

  async requestSaveEndpoint(): Promise<void> {
    await this.panel.getByRole("button", { name: "Save and reload", exact: true }).click();
    await expect(this.page.getByRole("dialog", { name: "Save endpoint and reload?", exact: true })).toBeVisible();
  }

  async cancelEndpointChange(): Promise<void> {
    await this.page.getByRole("dialog", { name: "Save endpoint and reload?", exact: true }).getByRole("button", { name: "Cancel", exact: true }).click();
  }

  async confirmEndpointChange(): Promise<void> {
    const dialog = this.page.getByRole("dialog", { name: /^(Save endpoint|Reset endpoint) and reload\?$/ });
    await expect(dialog).toContainText("unsent drafts");
    await pageCoverage.get(this.page)?.checkpoint();
    await Promise.all([
      this.page.waitForEvent("load"),
      dialog.getByRole("button", { name: /^(Save|Reset) and reload$/ }).click(),
    ]);
    await expect(this.page.getByRole("banner")).toBeVisible();
  }

  async resetEndpoint(): Promise<void> {
    await this.panel.getByRole("button", { name: "Reset to default", exact: true }).click();
    await this.confirmEndpointChange();
  }

  async shouldUseRememberedEndpoint(): Promise<void> {
    const endpoint = this.endpoint("page");
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(endpoint);
    await expect.poll(() => this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBe(endpoint);
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldKeepUnsavedEndpoint(): Promise<void> {
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(this.endpoint("page"));
    expect(await this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBeNull();
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldRejectOtherHost(): Promise<void> {
    await this.shouldShowEndpointFailure();
    await expect.poll(() => this.socketErrors.some(error => error.includes("403"))).toBe(true);
  }

  async shouldUseDefaultEndpoint(): Promise<void> {
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(this.defaultEndpoint());
    expect(await this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBeNull();
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldShowEndpointFailure(): Promise<void> {
    await expect(this.panel.getByText("Disconnected", { exact: true })).toBeVisible();
    await expect(this.panel.getByText(/Could not connect/)).toBeVisible();
    await expect(this.panel.getByRole("button", { name: "Reset to default", exact: true })).toBeEnabled();
  }

  async denyEndpointStorage(): Promise<void> {
    await this.page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "pi-chat:serverEndpoint") throw new DOMException("Denied", "SecurityError");
        return original.call(this, key, value);
      };
    });
  }

  async confirmFailedEndpointSave(): Promise<void> {
    await this.page.getByRole("dialog", { name: "Save endpoint and reload?", exact: true }).getByRole("button", { name: "Save and reload", exact: true }).click();
    await expect(this.panel.getByText(/Could not save the endpoint/)).toBeVisible();
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
    expect(await this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBeNull();
  }

  private pluginRow(name: string) { return this.panel.getByRole("group", { name: `${name} plugin`, exact: true }); }

  /** The drawer scrolls under a sticky header; center the row so controls stay clickable. */
  private async reveal(row: Locator): Promise<void> {
    await row.evaluate(element => element.scrollIntoView({ block: "center" }));
  }

  async setPluginEnabled(name: string, enabled: boolean): Promise<void> {
    const row = this.pluginRow(name);
    await this.reveal(row);
    const toggle = row.getByRole("switch", { name: `Enable ${name}`, exact: true });
    const serverWide = await row.getByText("Server-wide", { exact: true }).count() > 0;
    if (await toggle.isChecked() !== enabled) {
      // Keyboard activation follows the same control path without hit-testing the covered input.
      await toggle.focus();
      await this.page.keyboard.press("Space");
    }
    if (!enabled && serverWide) await this.page.getByRole("dialog", { name: `Disable ${name}?`, exact: true }).getByRole("button", { name: "Disable", exact: true }).click();
    await this.shouldHavePluginEnabled(name, enabled);
  }

  async shouldHavePluginEnabled(name: string, enabled: boolean): Promise<void> {
    const row = this.pluginRow(name);
    const toggle = row.getByRole("switch", { name: `Enable ${name}`, exact: true });
    await expect(toggle).toBeChecked({ checked: enabled });
    await expect(toggle).toBeEnabled();
    if (!enabled) await expect(row.getByText("Disabled", { exact: true })).toBeVisible();
    else await expect(row.getByText(/^(Starting|Stopping|Failed)$/)).toHaveCount(0);
  }

  async restartPlugin(name: string): Promise<void> {
    const row = this.pluginRow(name);
    await this.reveal(row);
    const serverWide = await row.getByText("Server-wide", { exact: true }).count() > 0;
    await row.getByRole("button", { name: `Restart ${name}`, exact: true }).click();
    if (serverWide) await this.page.getByRole("dialog", { name: `Restart ${name}?`, exact: true }).getByRole("button", { name: "Restart", exact: true }).click();
    await this.shouldHavePluginEnabled(name, true);
  }

  async disableAllPlugins(): Promise<void> {
    const names = await this.panel.getByRole("group", { name: "Plugins", exact: true }).getByRole("switch").evaluateAll(elements => elements.map(element => element.getAttribute("aria-label")!.replace(/^Enable /, "")));
    expect(names).toHaveLength(7);
    for (const name of names) await this.setPluginEnabled(name, false);
  }

  async shouldBlockPluginDraft(name: string): Promise<void> {
    const row = this.pluginRow(name);
    await expect(row.getByRole("switch")).toBeDisabled();
    await expect(row.getByText("Send or discard unsent work before disabling or restarting.")).toBeVisible();
  }

  async close(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.panel).not.toBeVisible();
  }
}
