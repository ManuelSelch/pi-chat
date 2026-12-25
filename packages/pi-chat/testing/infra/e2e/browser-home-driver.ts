import { expect, type Page } from "@playwright/test";

export class BrowserHomeDriver {
  constructor(private readonly page: Page) {}

  async shouldBeVisible(): Promise<void> {
    const home = this.page.getByRole("main").getByRole("region", { name: "Session activity", exact: true });
    await expect(home).toBeVisible();
    await expect(home.getByRole("textbox")).toHaveCount(0);
  }

}
