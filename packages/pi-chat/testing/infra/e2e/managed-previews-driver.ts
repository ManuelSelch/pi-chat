import { createServer, type AddressInfo } from "node:net";
import { expect, type Page } from "@playwright/test";
import { PiChatBrowserDriver } from "./pi-chat-browser-driver.js";

async function availablePorts() {
  const sockets = [createServer(), createServer()];
  try {
    await Promise.all(sockets.map(socket => new Promise<void>((resolve, reject) => {
      socket.once("error", reject);
      socket.listen(0, "127.0.0.1", resolve);
    })));
    return sockets.map(socket => (socket.address() as AddressInfo).port);
  } finally {
    await Promise.all(sockets.filter(socket => socket.listening).map(socket => new Promise<void>(resolve => socket.close(() => resolve()))));
  }
}

const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";

export class ManagedPreviewsDriver {
  private constructor(private readonly page: Page, private readonly app: PiChatBrowserDriver, private readonly ports: ReadonlyMap<string, number>) {}

  static async start(page: Page) {
    const ports = new Map(["Overview", "Compact"].map((name, index) => [name, index] as const));
    const numbers = await availablePorts();
    for (const [name, index] of ports) ports.set(name, numbers[index]!);
    const app = await PiChatBrowserDriver.start(page);
    const driver = new ManagedPreviewsDriver(page, app, ports);
    try {
      await app.sessions.create({ responses: [...ports].map(([name, port]) => {
        const source = `require("node:http").createServer((req, res) => {
          if (req.method === "POST" && req.url === "/stop") return res.end("stopping", () => process.exit(0));
          res.writeHead(200, {"Content-Type":"text/html"});
          res.end("<h1>${name}</h1>");
        }).listen(${port}, "127.0.0.1");`;
        return { prompt: `Start ${name}`, reply: `${name} requested`,
          tool: { name: "previews_start", args: { name, cwd: ".", command: `exec ${quote(process.execPath)} -e ${quote(source)}`, url: driver.url(name) } },
        };
      }) });
      return driver;
    } catch (error) {
      await app.dispose();
      throw error;
    }
  }

  private url(name: string) { return `http://127.0.0.1:${this.ports.get(name)}`; }
  private launcher() { return this.page.getByRole("button", { name: "Open plugin tab" }); }

  async askToStart(name: string) {
    await this.app.chat.sendPrompt(`Start ${name}`);
    await this.app.chat.shouldShowAssistantReply(`${name} requested`);
  }

  async shouldShow(name: string) {
    await expect(this.page.getByRole("tab", { name, exact: true, selected: true })).toBeVisible();
    await expect(this.page.locator(`iframe[src="${this.url(name)}/"]`).contentFrame().getByRole("heading", { name })).toBeVisible();
  }

  async closeTab(name: string) { await this.page.getByRole("button", { name: `Close ${name}`, exact: true }).click(); }

  async reopen(name: string) {
    await this.launcher().click();
    await this.page.getByRole("menuitem", { name, exact: true }).click();
  }

  async stopFromTab(name: string) {
    await expect(this.page.getByRole("tab", { name, exact: true, selected: true })).toBeVisible();
    await this.page.getByRole("button", { name: "Preview actions", exact: true }).click();
    await this.page.getByRole("menuitem", { name: "Stop preview", exact: true }).click();
  }

  async letProcessExit(name: string) {
    const response = await fetch(this.url(name) + "/stop", { method: "POST" });
    expect(response.ok).toBe(true);
    await response.text();
  }

  async shouldBeRemoved(name: string, lastPreview = false) {
    await expect(this.page.getByRole("tab", { name, exact: true })).toHaveCount(0);
    await expect.poll(async () => {
      try { await (await fetch(this.url(name), { signal: AbortSignal.timeout(500) })).text(); return true; }
      catch { return false; }
    }).toBe(false);
    if (lastPreview) {
      await this.app.preview.shouldHaveClosedSidebar();
      await this.app.preview.openSidebar();
    }
    await this.launcher().click();
    await expect(this.page.getByRole("menuitem", { name, exact: true })).toHaveCount(0);
    await this.page.keyboard.press("Escape");
  }

  dispose() { return this.app.dispose(); }
}
