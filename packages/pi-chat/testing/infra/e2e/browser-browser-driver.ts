import { expect, type Page } from "@playwright/test";
import { pageCoverage } from "./coverage/browser-coverage.js";

export class BrowserBrowserDriver {
  constructor(private readonly page: Page) {}

  async setViewport(width: number, height = 900): Promise<void> {
    await this.page.setViewportSize({ width, height });
  }

  async setColorScheme(colorScheme: "light" | "dark"): Promise<void> {
    await this.page.emulateMedia({ colorScheme });
    await expect(this.page.locator("html")).toHaveAttribute("data-mantine-color-scheme", colorScheme);
  }

  async reload(): Promise<void> {
    await pageCoverage.get(this.page)?.checkpoint();
    await this.page.reload({ waitUntil: "networkidle" });
    const composer = this.page.getByRole("textbox", { name: "Message Pi" });
    await expect(this.page.getByRole("region", { name: "Session activity", exact: true })).toBeVisible();
    await expect(composer).toHaveCount(0);
    await expect(this.page.locator('[data-session-id] button[aria-current="true"]')).toHaveCount(0);
    await expect(this.page.getByText("Connecting…", { exact: true })).not.toBeVisible();
  }
}
