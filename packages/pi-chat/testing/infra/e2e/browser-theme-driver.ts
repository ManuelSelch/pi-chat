import { expect, type Page } from "@playwright/test";

/** Real computed styles and socket lifecycle stay behind the feature DSL. */
export class BrowserThemeDriver {
  constructor(private readonly page: Page) {}
  async setSystemAppearance(mode: "light" | "dark"): Promise<void> {
    await this.page.emulateMedia({ colorScheme: mode });
  }
  async shouldFollowSystemAppearance(mode: "light" | "dark"): Promise<void> {
    const light = mode === "light";
    await expect(this.page.locator("html")).toHaveAttribute("data-mantine-color-scheme", mode);
    await expect(this.page.locator("body")).toHaveCSS("background-color", light ? "rgb(247, 248, 250)" : "rgb(24, 25, 30)");
    await expect(this.page.locator("body")).toHaveCSS("color", light ? "rgb(37, 39, 49)" : "rgb(229, 229, 237)");
    await expect(this.page.getByRole("banner")).toHaveCSS("border-bottom-color", light ? "rgb(215, 219, 226)" : "rgb(48, 49, 59)");
    const tokens = {
      "--mantine-color-blue-filled": light ? "#375ea5" : "#8b9baf",
      "--mantine-color-green-6": light ? "#28735a" : "#7bbda4",
      "--mantine-color-red-6": light ? "#bc0031" : "#f08080",
      "--mantine-color-orange-6": light ? "#b07500" : "#e8a05b",
      "--mantine-color-gray-7": light ? "#252731" : "#e5e5ed",
      "--mantine-color-default": light ? "#ffffff" : "#202127",
      "--mantine-color-default-color": light ? "#252731" : "#e5e5ed",
      "--mantine-color-default-border": light ? "#d7dbe2" : "#30313b",
    };
    for (const [name, value] of Object.entries(tokens))
      await expect.poll(() => this.page.locator("html").evaluate((el, token) => getComputedStyle(el).getPropertyValue(token).trim(), name)).toBe(value);
    const ready = this.page.getByRole("img", { name: "Ready", exact: true }).first();
    if (await ready.count())
      await expect(ready).toHaveCSS("background-color", light ? "rgb(40, 115, 90)" : "rgb(123, 189, 164)");
  }
  async shouldThemeSendButtonForSystemAppearance(mode: "light" | "dark"): Promise<void> {
    const light = mode === "light";
    const button = this.page.getByRole("button", { name: "Send message", exact: true });
    await expect(button).toBeEnabled();
    await expect(button).toHaveCSS("background-color", light ? "rgb(55, 94, 165)" : "rgb(139, 155, 175)");
    await expect(button).toHaveCSS("color", light ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)");
  }
  async shouldThemePortalForSystemAppearance(mode: "light" | "dark"): Promise<void> {
    const settings = this.page.getByRole("region", { name: "Settings" });
    await expect(settings).toHaveCSS("background-color", mode === "light" ? "rgb(247, 248, 250)" : "rgb(24, 25, 30)");
    await expect(settings).toHaveCSS("color", mode === "light" ? "rgb(37, 39, 49)" : "rgb(229, 229, 237)");
    const button = settings.getByRole("button", { name: "Back", exact: true });
    await expect(button).toBeVisible();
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
    await expect(this.page.getByRole("img", { name: "Ready", exact: true }).first()).toHaveCSS("background-color", "rgb(123, 189, 164)");
  }
  async shouldUseAppThemeShell(): Promise<void> {
    await expect(this.page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "dark");
    await expect(this.page.locator("body")).toHaveCSS("background-color", "rgb(24, 25, 30)");
    await expect(this.page.locator("body")).toHaveCSS("color", "rgb(229, 229, 237)");
    await expect(this.page.getByRole("banner")).toHaveCSS("border-bottom-color", "rgb(48, 49, 59)");
    await expect.poll(() => this.page.locator("html").evaluate(el => getComputedStyle(el).getPropertyValue("--mantine-color-blue-filled").trim())).toBe("#8b9baf");
  }
  async shouldUseNativeTextSelection(): Promise<void> {
    await expect.poll(() => this.page.locator("body").evaluate(el => getComputedStyle(el, "::selection").backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  }
  async shouldThemePortalAppTheme(): Promise<void> {
    await expect(this.page.getByRole("region", { name: "Settings" })).toHaveCSS("background-color", "rgb(24, 25, 30)");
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
