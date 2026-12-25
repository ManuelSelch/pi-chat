import { expect, type Page } from "@playwright/test";
import { PI_CHAT_LIGHT_COLORS, PI_CHAT_THEME_COLORS } from "../../../src/web/lib/theme/pi-chat-theme.js";

type Appearance = "light" | "dark";
function palette(mode: Appearance) {
  return mode === "light" ? PI_CHAT_LIGHT_COLORS : PI_CHAT_THEME_COLORS;
}
function rgb(hex: string) {
  const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
  return `rgb(${channels.join(", ")})`;
}

/** Real computed styles and socket lifecycle stay behind the feature DSL. */
export class BrowserThemeDriver {
  constructor(private readonly page: Page) {}
  async setSystemAppearance(mode: "light" | "dark"): Promise<void> {
    await this.page.emulateMedia({ colorScheme: mode });
  }
  async shouldFollowSystemAppearance(mode: Appearance): Promise<void> {
    await this.shouldThemeShell(mode);
    const colors = palette(mode);
    await this.shouldApplyTokens({
      "--mantine-color-blue-filled": colors.accent,
      "--mantine-color-green-6": colors.ready,
      "--mantine-color-red-6": colors.blocked,
      "--mantine-color-orange-6": colors.working,
      "--mantine-color-gray-7": colors.text,
      "--mantine-color-default": colors.panel,
      "--mantine-color-default-color": colors.text,
      "--mantine-color-default-border": colors.border,
    });
    const ready = this.page.getByRole("img", { name: "Ready", exact: true }).first();
    if (await ready.count()) await expect(ready).toHaveCSS("background-color", rgb(colors.ready));
  }
  async shouldThemeSendButtonForSystemAppearance(mode: Appearance): Promise<void> {
    const colors = palette(mode);
    const button = this.page.getByRole("button", { name: "Send message", exact: true });
    await expect(button).toBeEnabled();
    await expect(button).toHaveCSS("background-color", rgb(colors.accent));
    await expect(button).toHaveCSS("color", rgb(mode === "light" ? colors.panel : "#000000"));
  }
  async shouldThemePortalForSystemAppearance(mode: Appearance): Promise<void> {
    const colors = palette(mode);
    const settings = this.page.getByRole("region", { name: "Settings" });
    await expect(settings).toHaveCSS("background-color", rgb(colors.page));
    await expect(settings).toHaveCSS("color", rgb(colors.text));
    await expect(settings.getByRole("button", { name: "Back", exact: true })).toBeVisible();
  }
  private async shouldThemeShell(mode: Appearance): Promise<void> {
    const colors = palette(mode);
    await expect(this.page.locator("html")).toHaveAttribute("data-mantine-color-scheme", mode);
    await expect(this.page.locator("body")).toHaveCSS("background-color", rgb(colors.page));
    await expect(this.page.locator("body")).toHaveCSS("color", rgb(colors.text));
    await expect(this.page.getByRole("banner")).toHaveCSS("border-bottom-color", rgb(colors.border));
  }
  private async shouldApplyTokens(tokens: Record<string, string>): Promise<void> {
    await expect.poll(() => this.page.locator("html").evaluate((root, names) => {
      const styles = getComputedStyle(root);
      return Object.fromEntries(names.map(name => [name, styles.getPropertyValue(name).trim()]));
    }, Object.keys(tokens))).toEqual(tokens);
  }
  async rememberConflictingAppearance(system: "light" | "dark"): Promise<void> {
    await this.page.evaluate(mode => {
      const opposite = mode === "light" ? "dark" : "light";
      localStorage.setItem("pi-chat:lastTheme", JSON.stringify({ appearance: opposite }));
      localStorage.setItem("mantine-color-scheme-value", opposite);
    }, system);
  }
  async shouldUseAppTheme(): Promise<void> {
    await this.shouldUseAppThemeShell();
    await expect(this.page.getByRole("img", { name: "Ready", exact: true }).first()).toHaveCSS("background-color", rgb(PI_CHAT_THEME_COLORS.ready));
  }
  async shouldUseAppThemeShell(): Promise<void> {
    await this.shouldThemeShell("dark");
    await this.shouldApplyTokens({ "--mantine-color-blue-filled": PI_CHAT_THEME_COLORS.accent });
  }
  async shouldUseNativeTextSelection(): Promise<void> {
    await expect.poll(() => this.page.locator("body").evaluate(el => getComputedStyle(el, "::selection").backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  }
  async shouldThemePortalAppTheme(): Promise<void> {
    await this.shouldThemePortalForSystemAppearance("dark");
  }
  async rememberLegacyLightAppearance(): Promise<void> {
    await this.page.evaluate(() => {
      localStorage.setItem("pi-chat:lastTheme", JSON.stringify({ name: "old-light", appearance: "light", colors: {
        accent: "#23614c", text: "#182d25", muted: "#666666", border: "#888888", selectedBg: "#eeeeee", mdLink: "#23614c",
        success: "#28734c", warning: "#aa9900", error: "#aa0000", userMessageBg: "#ffffff", userMessageText: "#182d25",
        thinkingText: "#666666", toolDiffAdded: "#28734c", toolDiffRemoved: "#aa0000",
      }, surfaces: { pageBg: "#f6f3e8", cardBg: "#fffdf4", infoBg: "#e6eee4" } }));
      localStorage.setItem("mantine-color-scheme-value", "light");
    });
  }
  async reconnect(): Promise<void> {
    // Interrupt just this page's real socket; the server and SDK reconnect normally.
    const previousCount = await this.page.evaluate(() => {
      const sockets = (window as unknown as { themeTestSockets: WebSocket[] }).themeTestSockets;
      sockets.at(-1)!.close(1000, "isolated theme test");
      return sockets.length;
    });
    await expect.poll(() => this.page.evaluate(() => {
      const sockets = (window as unknown as { themeTestSockets: WebSocket[] }).themeTestSockets;
      return sockets.at(-1)?.readyState === WebSocket.OPEN ? sockets.length : 0;
    })).toBeGreaterThan(previousCount);
    await expect(this.page.getByText("Waiting for the Pi Chat server…", { exact: true })).not.toBeVisible();
    await expect(this.page.getByText("Connecting…", { exact: true })).not.toBeVisible();
    await expect(this.page.getByRole("textbox", { name: "Message Pi" })).toBeEnabled();
  }
  async prepareReconnectProbe(): Promise<void> {
    await this.page.addInitScript(() => {
      const Native = window.WebSocket;
      const sockets: WebSocket[] = [];
      (window as unknown as { themeTestSockets: WebSocket[] }).themeTestSockets = sockets;
      window.WebSocket = class extends Native {
        constructor(url: string | URL, protocols?: string | string[]) { super(url, protocols); sockets.push(this); }
      };
    });
  }
}
