import { expect, type Locator, type Page } from "@playwright/test";
import { pageCoverage } from "./coverage/browser-coverage.js";

export class BrowserSettingsDriver {
  private readonly panel: Locator;
  private readonly socketErrors: string[] = [];

  constructor(private readonly page: Page) {
    page.on("websocket", socket => socket.on("socketerror", error => this.socketErrors.push(error)));
    this.panel = page.getByRole("region", { name: "Settings", exact: true });
  }

  async open(): Promise<void> {
    if (!await this.page.getByRole("button", { name: "Settings", exact: true }).isVisible()) await this.page.getByRole("button", { name: "Sessions", exact: true }).click();
    await this.page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(this.panel).toBeVisible();
  }

  async setFilesAccess(permission: "Open" | "See", allowed: boolean): Promise<void> {
    await this.selectSection("Agent access");
    const toggle = this.panel.getByRole("region", { name: "Agent access", exact: true }).getByRole("group", { name: "Files" }).getByRole("switch", { name: permission, exact: true });
    if (await toggle.isChecked() !== allowed) await toggle.locator("+ .mantine-Switch-track").click();
    await expect(toggle).toBeChecked({ checked: allowed });
  }

  async openFromSwitcher(): Promise<void> {
    await this.page.locator("body").press("Meta+o");
    const search = this.page.getByRole("textbox", { name: /^(Search folders, worktrees, sessions and actions|Search sessions and projects)$/ });
    await this.page.getByRole("button", { name: "/ Actions", exact: true }).click();
    await search.fill("/set");
    await expect(this.page.getByRole("option", { name: /Action: Settings/ })).toHaveAttribute("aria-selected", "true");
    await search.press("Enter");
    await this.shouldUseWorkspacePage();
  }

  async back(): Promise<void> {
    await this.panel.getByRole("button", { name: "Back", exact: true }).click();
    await expect(this.panel).toBeHidden();
  }

  async browserBack(): Promise<void> {
    await this.page.goBack();
    await expect(this.panel).toBeHidden();
  }

  async browserForward(): Promise<void> {
    await this.page.goForward();
    await this.shouldUseWorkspacePage();
  }

  async openDirect(): Promise<void> {
    await this.page.goto(new URL("/settings", this.page.url()).href);
    await this.shouldUseWorkspacePage();
  }

  async selectSection(section: "Preferences" | "Agent access" | "Plugins" | "Server"): Promise<void> {
    const nav = this.panel.getByRole("navigation", { name: "Settings sections" });
    const button = nav.getByRole("button", { name: section, exact: true });
    if (await button.getAttribute("aria-current") !== "page") await button.click();
    await expect(button).toHaveAttribute("aria-current", "page");
    await expect(this.panel.getByRole("heading", { name: section, level: 2 })).toBeVisible();
  }

  async shouldHighlightInsetSidebarRow(section: "Preferences" | "Plugins" | "Server"): Promise<void> {
    const button = this.panel.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: section, exact: true });
    const row = await button.evaluate(node => {
      const nav = node.parentElement!;
      const rail = nav.parentElement!;
      const style = getComputedStyle(node);
      const bounds = node.getBoundingClientRect();
      return {
        fillsNav: bounds.width === nav.getBoundingClientRect().width,
        inset: bounds.left - rail.getBoundingClientRect().left,
        iconInset: node.querySelector("svg")!.getBoundingClientRect().left - bounds.left - parseFloat(style.borderLeftWidth),
        fill: style.backgroundColor,
        border: style.borderLeftColor,
        radius: parseFloat(style.borderTopLeftRadius),
      };
    });
    expect(row.fillsNav).toBe(true);
    expect(row.inset).toBeGreaterThan(0);
    expect(row.iconInset).toBeGreaterThanOrEqual(10);
    expect(row.fill).not.toBe("rgba(0, 0, 0, 0)");
    expect(row.border).not.toBe("rgba(0, 0, 0, 0)");
    expect(row.radius).toBeGreaterThan(0);
  }

  async shouldShowAgentAccessLocation(): Promise<void> {
    const access = this.panel.getByRole("region", { name: "Agent access", exact: true });
    await expect(access).toBeVisible();
    const files = access.getByRole("group", { name: "Files", exact: true });
    await expect(files.getByRole("switch", { name: "Open", exact: true })).not.toBeChecked();
    await expect(files.getByRole("switch", { name: "See", exact: true })).not.toBeChecked();
  }

  async shouldRestoreSwitcher(): Promise<void> {
    const search = this.page.getByRole("textbox", { name: /^(Search folders, worktrees, sessions and actions|Search sessions and projects)$/ });
    await expect(search).toHaveValue("/set");
    await expect(search).toBeFocused();
    await expect(this.page.getByRole("button", { name: "/ Actions", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(this.page.getByRole("option", { name: /Action: Settings/ })).toHaveAttribute("aria-selected", "true");
  }

  async shouldFocusPage(): Promise<void> {
    await expect(this.panel).toBeFocused();
    await expect(this.panel.getByRole("button", { name: "Back", exact: true })).not.toBeFocused();
  }

  async tabToBack(): Promise<void> {
    await this.page.keyboard.press("Tab");
    const back = this.panel.getByRole("button", { name: "Back", exact: true });
    await expect(back).toBeFocused();
    await expect(back).toHaveCSS("outline-style", "solid");
  }

  async shouldNotShowKeyboardOutline(section: "Preferences" | "Plugins" | "Server"): Promise<void> {
    const button = this.panel.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: section, exact: true });
    await expect(button).toHaveCSS("outline-style", "none");
  }

  async shouldNotRestoreSwitcher(): Promise<void> {
    await expect(this.page.getByRole("dialog", { name: "Quick switcher", exact: true })).toHaveCount(0);
  }

  async shouldUseWorkspacePage(): Promise<void> {
    await expect(this.page).toHaveURL(url => url.pathname === "/settings");
    await expect(this.panel).toBeVisible();
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
    await expect(this.page.getByRole("main")).toHaveCount(1);
    const geometry = await this.panel.evaluate(panel => {
      const bounds = panel.getBoundingClientRect();
      return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, viewportWidth: innerWidth, viewportHeight: innerHeight };
    });
    expect(geometry.x).toBe(0);
    expect(geometry.y).toBe(0);
    expect(geometry.width).toBe(geometry.viewportWidth);
    expect(geometry.height).toBe(geometry.viewportHeight);
  }

  async shouldMatchWorkspaceHeader(): Promise<void> {
    const appearance = async (header: Locator, action: string, title: string) => {
      const button = header.getByRole("button", { name: action, exact: true });
      const label = header.getByText(title, { exact: true });
      return {
        height: (await header.boundingBox())?.height,
        background: await header.evaluate(node => getComputedStyle(node).backgroundColor),
        divider: await header.evaluate(node => getComputedStyle(node).borderBottom),
        button: await button.boundingBox(),
        titleInset: (await label.boundingBox())?.x,
        titleFont: await label.evaluate(node => getComputedStyle(node).font),
      };
    };
    const workspace = await appearance(this.page.getByRole("banner"), "Sessions", "Home");
    await this.open();

    expect(await appearance(this.panel.getByRole("banner"), "Back", "Settings")).toEqual(workspace);
  }

  async shouldSpaceContentBelowHeader(layout: "wide" | "narrow"): Promise<void> {
    const main = this.panel.getByRole("main");
    const heading = (await main.getByRole("heading", { level: 2 }).boundingBox())!;
    const content = (await main.boundingBox())!;
    const header = (await this.panel.getByRole("banner").boundingBox())!;
    const nav = (await this.panel.getByRole("navigation", { name: "Settings sections" }).boundingBox())!;

    const headerBottom = header.y + header.height;
    if (layout === "wide") {
      expect(heading.y - headerBottom).toBeGreaterThanOrEqual(40);
      expect(nav.y - headerBottom).toBeCloseTo(24);
    } else {
      expect(nav.y - headerBottom).toBeGreaterThanOrEqual(16);
      expect(heading.y - content.y).toBeGreaterThanOrEqual(32);
    }
  }

  async shouldShowOnlyChatVersion(): Promise<void> {
    const footer = this.panel.getByLabel("Pi Chat version", { exact: true });
    await expect(footer).toContainText(/^Pi Chat (dev|.+)$/);
    await expect(footer).toHaveCSS("font-size", "11px");
    await expect(this.panel.getByText(/Pi Server|Pi SDK|Unavailable/)).toHaveCount(0);
    await expect(this.panel.getByRole("group", { name: "Preferences", exact: true }).getByRole("switch")).toHaveCount(3);
  }

  async shouldUseConsistentToggleSizes(): Promise<void> {
    await this.selectSection("Preferences");
    const sizes = () => this.panel.getByRole("group").locator(".mantine-Switch-track").evaluateAll(elements => [...new Set(
      elements.map(track => {
        const { width, height } = getComputedStyle(track);
        return `${width}x${height}`;
      }),
    )].filter(size => size !== "0pxx0px"));
    await expect(this.panel.getByRole("group", { name: "Preferences", exact: true }).getByRole("switch")).toHaveCount(3);
    const preferences = await sizes();
    expect(preferences).toHaveLength(1);
    await this.selectSection("Plugins");
    await expect(this.panel.getByRole("group", { name: "Plugins", exact: true }).getByRole("switch").first()).toBeVisible();
    expect(await sizes()).toEqual(preferences);
    await this.selectSection("Agent access");
    await expect(this.panel.getByRole("group", { name: "Files", exact: true }).getByRole("switch", { name: "Open", exact: true })).toBeVisible();
    expect(await sizes()).toEqual(preferences);
    await this.selectSection("Preferences");
  }

  async shouldSpacePreferencesEvenly(): Promise<void> {
    const preferences = this.panel.getByRole("group", { name: "Preferences", exact: true });
    const [first, second, third] = await preferences.locator(".mantine-Switch-root").evaluateAll(elements =>
      elements.map(element => {
        const { top, bottom } = element.getBoundingClientRect();
        return { top, bottom };
      }),
    );
    if (!first || !second || !third) throw new Error("Expected three preference switches");
    expect(second.top - first.bottom).toBeCloseTo(third.top - second.bottom);
  }

  async shouldKeepToggleSizeWhenActivated(): Promise<void> {
    const toggle = this.panel.getByRole("switch", { name: "Compact transcript", exact: true });
    const track = toggle.locator("+ .mantine-Switch-track");
    const dimensions = () => track.evaluate(element => {
      const { width, height } = getComputedStyle(element);
      return { width, height };
    });
    const checked = await toggle.isChecked();
    const before = await dimensions();

    await track.click();

    await expect(toggle).toBeChecked({ checked: !checked });
    expect(await dimensions()).toEqual(before);
  }

  async shouldScrollToLowerControls(): Promise<void> {
    await this.editEndpoint("other-host");
    await expect(this.panel.getByText(/same host and port/)).toBeVisible();
    const scroll = await this.panel.evaluate(panel => ({
      overflow: getComputedStyle(panel).overflowY,
      taller: panel.scrollHeight > panel.clientHeight,
    }));
    expect(scroll.overflow).toBe("auto");
    expect(scroll.taller).toBe(true);
    await this.panel.getByRole("button", { name: "Reset to default", exact: true }).scrollIntoViewIfNeeded();
    await expect(this.panel.getByRole("button", { name: "Reset to default", exact: true })).toBeInViewport();
    const footer = this.panel.getByLabel("Pi Chat version", { exact: true });
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeInViewport();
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
    await this.selectSection("Server");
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
    await this.selectSection("Server");
    await this.panel.getByRole("button", { name: "Reset to default", exact: true }).click();
    await this.confirmEndpointChange();
  }

  async shouldUseRememberedEndpoint(): Promise<void> {
    await this.selectSection("Server");
    const endpoint = this.endpoint("page");
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(endpoint);
    await expect.poll(() => this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBe(endpoint);
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldKeepUnsavedEndpoint(): Promise<void> {
    await this.selectSection("Server");
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(this.endpoint("page"));
    expect(await this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBeNull();
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldRejectOtherHost(): Promise<void> {
    await this.shouldShowEndpointFailure();
    await expect.poll(() => this.socketErrors.some(error => error.includes("403"))).toBe(true);
  }

  async shouldUseDefaultEndpoint(): Promise<void> {
    await this.selectSection("Server");
    await expect(this.panel.getByRole("textbox", { name: "WebSocket endpoint" })).toHaveValue(this.defaultEndpoint());
    expect(await this.page.evaluate(() => localStorage.getItem("pi-chat:serverEndpoint"))).toBeNull();
    await expect(this.panel.getByText("Connected", { exact: true })).toBeVisible();
  }

  async shouldShowEndpointFailure(): Promise<void> {
    await this.selectSection("Server");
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

  /** Center the row in the scrollable Settings page. */
  private async reveal(row: Locator): Promise<void> {
    await row.evaluate(element => element.scrollIntoView({ block: "center" }));
  }

  async rescanPlugins(): Promise<void> {
    await this.selectSection("Plugins");
    await this.panel.getByRole("button", { name: "Rescan plugins", exact: true }).click();
  }

  async shouldNotListPlugin(name: string): Promise<void> {
    await this.selectSection("Plugins");
    await expect(this.pluginRow(name)).toHaveCount(0);
  }

  async setPluginEnabled(name: string, enabled: boolean): Promise<void> {
    await this.selectSection("Plugins");
    const row = this.pluginRow(name);
    await this.reveal(row);
    const toggle = row.getByRole("switch", { name: `Enable ${name}`, exact: true });
    const serverWide = await row.getAttribute("data-scope") === "server";
    const changing = await toggle.isChecked() !== enabled;
    if (changing) {
      // Keyboard activation follows the same control path without hit-testing the covered input.
      await toggle.focus();
      await this.page.keyboard.press("Space");
    }
    if (changing && !enabled && serverWide) await this.page.getByRole("dialog", { name: `Disable ${name}?`, exact: true }).getByRole("button", { name: "Disable", exact: true }).click();
    await this.shouldHavePluginEnabled(name, enabled);
  }

  async shouldHavePluginEnabled(name: string, enabled: boolean): Promise<void> {
    await this.selectSection("Plugins");
    const row = this.pluginRow(name);
    const toggle = row.getByRole("switch", { name: `Enable ${name}`, exact: true });
    await expect(toggle).toBeChecked({ checked: enabled });
    await expect(toggle).toBeEnabled();
    await expect(row.getByText(/^(Starting|Stopping|Failed)$/)).toHaveCount(0);
  }

  async reloadPlugin(name: string): Promise<void> {
    await this.selectSection("Plugins");
    const row = this.pluginRow(name);
    await this.reveal(row);
    const serverWide = await row.getAttribute("data-scope") === "server";
    await row.getByRole("button", { name: `Reload ${name}`, exact: true }).click();
    if (serverWide) await this.page.getByRole("dialog", { name: `Reload ${name}?`, exact: true }).getByRole("button", { name: "Reload", exact: true }).click();
    await this.shouldHavePluginEnabled(name, true);
    await expect(this.panel.getByText(`${name} reloaded.`, { exact: true })).toBeVisible();
  }

  async rebuildPlugin(name: string): Promise<void> {
    await this.selectSection("Plugins");
    const row = this.pluginRow(name);
    await this.reveal(row);
    await row.getByRole("button", { name: `Reload ${name}`, exact: true }).click();
    await this.page.getByRole("dialog", { name: `Reload ${name}?`, exact: true })
      .getByRole("button", { name: "Rebuild & reload", exact: true }).click();
  }

  async shouldShowPluginRebuilt(name: string): Promise<void> {
    await this.shouldHavePluginEnabled(name, true);
    await expect(this.panel.getByText(`${name} rebuilt and reloaded.`, { exact: true })).toBeVisible();
  }

  async shouldShowPluginBuildFailure(name: string): Promise<void> {
    await this.selectSection("Plugins");
    await this.shouldHavePluginEnabled(name, true);
    await expect(this.panel.getByText("Could not rebuild the plugin. Check the server logs. The previous build is still active.", { exact: true })).toBeVisible();
  }

  async shouldShowPluginWebRollback(): Promise<void> {
    await expect(this.panel.getByRole("alert").filter({ hasText: "The previous build was restored." })).toBeVisible();
  }

  async disableAllPlugins(): Promise<void> {
    await this.selectSection("Plugins");
    const names = await this.panel.getByRole("group", { name: "Plugins", exact: true }).getByRole("switch", { name: /^Enable / }).evaluateAll(elements => elements.map(element => element.getAttribute("aria-label")!.replace(/^Enable /, "")));
    expect(names).toEqual(["Folder Opening", "Chimes", "Diff Viewer", "File Viewer", "Previews", "Attachments", "File Opening", "Terminal", "Token Usage", "Follow-up Review", "Worktrees", "Kaneo"]);
    for (const name of names) await this.setPluginEnabled(name, false);
  }

  async shouldBlockPluginDraft(name: string): Promise<void> {
    await this.selectSection("Plugins");
    const row = this.pluginRow(name);
    await expect(row.getByRole("switch")).toBeDisabled();
    await expect(row.getByText("Send or discard unsent work before disabling or restarting.")).toBeVisible();
  }

  async close(): Promise<void> {
    // A closing confirmation retains Escape ownership through its exit.
    await expect(this.page.getByRole("dialog")).toHaveCount(0);
    await this.page.keyboard.press("Escape");
    await expect(this.panel).not.toBeVisible();
    await expect(this.page).toHaveURL(url => url.pathname !== "/settings");
  }
}
