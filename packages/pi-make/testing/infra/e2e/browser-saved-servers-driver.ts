import { expect, type Page } from "@playwright/test";

const peer = "http://127.0.0.1:18897";
const peerEndpoint = "ws://127.0.0.1:18897/ws";

export class BrowserSavedServersDriver {
  constructor(private readonly page: Page) {}

  async makePeerUnavailableWithoutPlugin(): Promise<void> {
    await this.page.routeWebSocket(peerEndpoint, socket => socket.close());
    await this.page.evaluate(endpoint => {
      localStorage.setItem(`pi-chat:plugins:${endpoint}`, JSON.stringify({ "saved-servers": false }));
    }, peerEndpoint);
  }

  private quickOpenSearch() { return this.page.getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" }); }

  async connectToSavedServer(name: string): Promise<void> {
    await this.page.keyboard.press("ControlOrMeta+k");
    await this.quickOpenSearch().fill("/switch server");
    await this.page.getByRole("option", { name: /Action: Switch server/ }).click();
    await this.page.getByRole("dialog", { name: "Switch server" }).getByRole("button", { name: "Add server…" }).click();
    const add = this.page.getByRole("dialog", { name: "Add server" });
    await add.getByRole("textbox", { name: "Name" }).fill(name);
    await add.getByRole("textbox", { name: "Pi Chat URL" }).fill(peer);
    await add.getByRole("button", { name: "Connect", exact: true }).click();
  }

  async shouldLeaveRecoveryToSettings(): Promise<void> {
    await expect(this.page.getByText("Waiting for the Pi Chat server…", { exact: true })).toBeVisible();
    await expect(this.page.getByRole("button", { name: /^Back to This / })).toHaveCount(0);
    await this.page.keyboard.press("ControlOrMeta+k");
    await this.quickOpenSearch().fill("/server");
    await expect(this.page.getByRole("option", { name: /Action: Switch server/ })).toHaveCount(0);
    await this.quickOpenSearch().fill("/back to");
    await expect(this.page.getByRole("option", { name: /Action: Back to This / })).toHaveCount(0);
    await this.page.keyboard.press("Escape");
  }

  async backToOriginalWorkspace(): Promise<void> {
    const server = this.page.getByRole("group", { name: "Backend server" });
    await expect(server.getByText("Workspace target: 127.0.0.1:18897", { exact: true })).toBeVisible();
    await server.getByRole("button", { name: /^Back to This / }).click();
    await expect(this.page.getByRole("region", { name: "Settings", exact: true })).toBeHidden();
  }
}
