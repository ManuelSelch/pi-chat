import { expect, type Page } from "@playwright/test";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/AGSWyP8F5gLCJz9MaQAAAABJRU5ErkJggg==";

export class BrowserAttachmentsDriver {
  constructor(private readonly page: Page) {}
  private composer() { return this.page.getByRole("textbox", { name: "Message Pi" }); }
  private form() { return this.page.locator("form").filter({ has: this.composer() }); }

  async chooseImage(): Promise<void> {
    await this.page.getByLabel("Choose images").setInputFiles({ name: "Screenshot-date.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await this.shouldHaveReadyImages(1);
  }
  async pasteImage(): Promise<void> {
    await this.composer().evaluate((element, data) => {
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "clipboard.png", { type: "image/png" }));
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }));
    }, png);
  }
  async dropImage(): Promise<void> {
    await this.form().evaluate((element, data) => {
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "dropped.png", { type: "image/png" }));
      element.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, png);
  }
  async shouldHaveReadyImages(count: number): Promise<void> {
    await expect(this.form().getByRole("button", { name: /^Remove image/ })).toHaveCount(count);
    await expect(this.form().getByRole("status", { name: "Uploading image" })).toHaveCount(0);
    await expect(this.form().getByRole("button", { name: /^Retry image/ })).toHaveCount(0);
    await expect(this.form().getByText(/Screenshot-date|Ready|\d+ images?/, { exact: true })).toHaveCount(0);
  }
  async removeImage(): Promise<void> {
    await this.form().getByRole("button", { name: "Remove image 1", exact: true }).click();
  }
  async send(): Promise<void> {
    await this.page.getByRole("button", { name: "Send message", exact: true }).click();
  }
  async shouldShowSentImage(): Promise<void> {
    const image = this.page.getByRole("main").getByRole("img", { name: "Attached image 1", exact: true });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await this.shouldHaveReadyImages(0);
    await expect(this.composer()).toHaveValue("");
  }
  async reload(): Promise<void> {
    await this.page.reload();
    await expect(this.composer()).toBeEnabled();
  }
  async shouldRetainUnsupportedModel(): Promise<void> {
    await expect(this.page.getByText("Select a model that supports images before sending attachments.", { exact: true })).toBeVisible();
    await this.shouldHaveReadyImages(1);
    await expect(this.composer()).toBeEnabled();
  }
  async shouldRejectCommand(): Promise<void> {
    await this.composer().fill("!pwd");
    await this.composer().press("Enter");
    await expect(this.page.getByText("Send images separately from shell or slash commands.", { exact: true })).toBeVisible();
    await this.shouldHaveReadyImages(1);
    await expect(this.composer()).toHaveValue("!pwd");
  }
}
