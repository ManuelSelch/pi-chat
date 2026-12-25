import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { launchPanelPlugin } from "./browser-panel-driver.js";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, type Page } from "@playwright/test";
import WebSocket from "ws";
import { PiClient, createWebSocketTransport } from "@manuelselch/pi-sdk";
import type { TestWorld } from "../pi-chat/test-world.js";
const exec = promisify(execFile);
const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
type Context = { id: string; project: string; directory: string };

/** Real xterm keyboard/DOM, host PTY, temporary files and HTTP services. */
export class BrowserTerminalDriver {
  private readonly contexts = new Map<string, Context>();
  private readonly services = new Map<string, { pid: number; port: number; url: string }>();
  private identity?: { pid: number; sessionId: string };
  private editor?: { path: string; tty: string };
  constructor(private readonly page: Page, private readonly world: TestWorld) {}
  private panel() { return this.page.getByRole("complementary", { name: "Side panel", exact: true }); }
  private terminal() { return this.panel().getByRole("region", { name: "Terminal", exact: true }); }
  private input() { return this.terminal().locator(".xterm-helper-textarea"); }
  private rows() { return this.terminal().locator(".xterm-rows > div"); }
  private async context(): Promise<Context> {
    const id = await this.terminal().getAttribute("data-session-id");
    if (!id) throw new Error("Terminal has no live session identity");
    const found = this.contexts.get(id);
    if (found) return found;
    const endpoint = new URL("/ws", this.page.url()); endpoint.protocol = "ws:";
    const client = new PiClient({ endpoint: endpoint.href, transport: createWebSocketTransport(url => new WebSocket(url)) });
    client.start();
    try {
      await expect.poll(() => client.getState().connection.phase).toBe("ready");
      const runtime = client.getState().inventory.find(session => session.sessionId === id);
      if (!runtime) throw new Error("Active terminal is not in the live session inventory");
      const directory = join(this.world.projectPath, ".terminal-fixtures", id);
      await mkdir(directory, { recursive: true });
      const context = { id, project: runtime.projectPath, directory };
      this.contexts.set(id, context);
      return context;
    } finally { client.dispose(); }
  }
  async open(): Promise<void> {
    if (!await this.panel().isVisible()) await this.page.getByRole("button", { name: "Toggle side panel", exact: true }).click();
    await launchPanelPlugin(this.page, "Terminal");
    await expect(this.terminal()).toBeVisible();
    await expect.poll(async () => await this.terminal().getByRole("button", { name: "Start terminal", exact: true }).isVisible() || (await this.rows().allTextContents()).some(row => /\$\s*$/.test(row))).toBe(true);
    await expect(this.terminal().getByText("Terminal unavailable", { exact: true })).toHaveCount(0);
  }
  async start(): Promise<void> { await this.terminal().getByRole("button", { name: "Start terminal", exact: true }).click(); await this.shouldHaveCompactPrompt(); }
  async run(command: string): Promise<void> {
    await expect(this.terminal()).toHaveAttribute("aria-busy", "false");
    await this.input().focus();
    await this.page.keyboard.insertText(command);
    await this.input().press("Enter");
  }
  async pasteAndRun(command: string): Promise<void> {
    await this.page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await this.page.evaluate(text => navigator.clipboard.writeText(text), command);
    await this.input().focus();
    await this.page.keyboard.press(process.platform === "darwin" ? "Meta+v" : "Control+Shift+v");
    await this.input().press("Enter");
  }
  async shouldCopyOutputLine(text: string): Promise<void> {
    const row = this.rows().filter({ hasText: new RegExp(`^${text}$`) }).last();
    const box = await row.boundingBox();
    if (!box) throw new Error("Output row is not rendered");
    await this.page.mouse.move(box.x + 1, box.y + box.height / 2);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 6 });
    await this.page.mouse.up();
    await this.page.keyboard.press(process.platform === "darwin" ? "Meta+c" : "Control+c");
    await expect.poll(async () => (await this.page.evaluate(() => navigator.clipboard.readText())).trim()).toBe(text);
    await this.input().click();
  }
  async shouldShowOutputLine(text: string): Promise<void> {
    await expect.poll(async () => (await this.rows().allTextContents()).map(row => row.trim())).toContain(text);
  }
  async shouldHaveCompactPrompt(): Promise<void> {
    await expect(this.terminal()).toHaveAttribute("aria-busy", "false");
    await expect.poll(async () => (await this.rows().allTextContents()).some(row => row.trim() === "$"), { timeout: 5000 }).toBe(true);
    await expect(this.terminal().getByText("zsh", { exact: true })).toHaveCount(0);
    await expect(this.terminal().getByRole("button", { name: "Start terminal", exact: true })).toHaveCount(0);
  }
  async shouldRunInSessionProject(): Promise<void> {
    const context = await this.context();
    const path = join(context.directory, "cwd.txt");
    await this.run(`pwd > ${quote(path)}`);
    await expect.poll(async () => (await readFile(path, "utf8").catch(() => "")).trim()).toBe(context.project);
  }
  private async launchService(name: string, foreground: boolean) {
    const context = await this.context();
    const info = join(context.directory, `${name}.json`);
    const script = join(context.directory, `${name}.cjs`);
    await writeFile(script, `const fs=require('node:fs'),http=require('node:http');const s=http.createServer((q,r)=>r.end(${JSON.stringify(name)}));s.listen(0,'127.0.0.1',()=>fs.writeFileSync(${JSON.stringify(info)},JSON.stringify({pid:process.pid,port:s.address().port})));`);
    await this.run(`${quote(process.execPath)} ${quote(script)}${foreground ? "" : " &"}`);
    await expect.poll(async () => readFile(info, "utf8").catch(() => "")).not.toBe("");
    const service = JSON.parse(await readFile(info, "utf8")) as { pid: number; port: number };
    this.services.set(name, { ...service, url: `http://127.0.0.1:${service.port}` });
    await this.shouldServe(name);
  }
  async startService(name: string): Promise<void> { await this.launchService(name, false); }
  async startForegroundService(name: string): Promise<void> { await this.launchService(name, true); }
  async shouldServe(name: string): Promise<void> {
    const service = this.services.get(name)!;
    expect(alive(service.pid)).toBe(true);
    expect(await (await fetch(service.url)).text()).toBe(name);
  }
  async shouldHaveReleasedService(name: string): Promise<void> {
    const service = this.services.get(name)!;
    await expect.poll(() => alive(service.pid)).toBe(false);
    await expect.poll(async () => fetch(service.url, { signal: AbortSignal.timeout(200) }).then(() => false, () => true)).toBe(true);
  }
  private async shellIdentity() {
    const context = await this.context();
    const path = join(context.directory, "shell.pid");
    await rm(path, { force: true });
    await this.run(`printf '%s' $$ > ${quote(path)}`);
    await expect.poll(async () => Number(await readFile(path, "utf8").catch(() => "0"))).toBeGreaterThan(0);
    return { pid: Number(await readFile(path, "utf8")), sessionId: context.id };
  }
  async rememberShellIdentity(): Promise<void> { this.identity = await this.shellIdentity(); }
  async shouldKeepShellIdentity(): Promise<void> { expect(await this.shellIdentity()).toEqual(this.identity); expect(alive(this.identity!.pid)).toBe(true); }
  async shouldHaveNewShellIdentity(): Promise<void> {
    await this.shouldHaveCompactPrompt();
    const identity = await this.shellIdentity();
    expect(identity.pid).not.toBe(this.identity!.pid);
    expect(identity.sessionId).toBe(this.identity!.sessionId);
    await expect.poll(() => alive(this.identity!.pid)).toBe(false);
  }
  async setSessionEnvironment(value: string): Promise<void> { await this.run(`export PI_TERMINAL_SESSION=${quote(value)}`); }
  async shouldKeepSessionEnvironment(value: string): Promise<void> { await this.run("printf '\\n%s\\n' \"$PI_TERMINAL_SESSION\""); await this.shouldShowOutputLine(value); }
  async shouldHaveFreshSessionEnvironment(): Promise<void> { await this.run("printf '\\n%s\\n' \"${PI_TERMINAL_SESSION-unset}\""); await this.shouldShowOutputLine("unset"); }
  async openNano(path: string): Promise<void> {
    const context = await this.context();
    const ttyPath = join(context.directory, "tty.txt");
    const file = join(context.project, path);
    await this.run(`tty > ${quote(ttyPath)}; nano ${quote(file)}`);
    await expect.poll(async () => (await this.rows().allTextContents()).join("\n")).toMatch(/\^X Exit/);
    this.editor = { path: file, tty: (await readFile(ttyPath, "utf8")).trim() };
  }
  async typeInEditor(text: string): Promise<void> { await this.input().focus(); await this.page.keyboard.insertText(text); }
  async pressInEditor(key: string): Promise<void> { await this.input().press(key); }
  async shouldKeepEditorOpenAndPanelExpanded(): Promise<void> {
    await expect(this.panel()).toHaveAttribute("data-expanded", "true");
    await expect.poll(async () => (await this.rows().allTextContents()).join("\n")).toContain("Edited inside Pi Chat");
  }
  async shouldFitPanel(): Promise<void> {
    const tty = this.editor!.tty;
    await expect.poll(async () => {
      const { stdout } = await exec("stty", [process.platform === "darwin" ? "-f" : "-F", tty, "size"]);
      const [rows, cols] = stdout.trim().split(/\s+/).map(Number);
      const geometry = await this.terminal().locator(".xterm-screen").evaluate(element => {
        const box = element.getBoundingClientRect();
        const container = element.closest('[data-testid="terminal-emulator"]')!.getBoundingClientRect();
        const styles = getComputedStyle(element.querySelector(".xterm-rows")!);
        const canvas = document.createElement("canvas"); const ctx = canvas.getContext("2d")!;
        ctx.font = `${styles.fontSize} ${styles.fontFamily}`;
        return { rows: element.querySelectorAll(".xterm-rows > div").length, width: box.width, cellWidth: ctx.measureText("W").width,
          inside: box.x >= container.x && box.right <= container.right + 1 && box.bottom <= container.bottom + 1 };
      });
      return geometry.inside && geometry.rows === rows && Math.abs(geometry.width - cols! * geometry.cellWidth) < cols!;
    }).toBe(true);
  }
  async saveAndExitNano(): Promise<void> {
    // Cancel a pending Escape prefix, then use the editor's visible save-on-exit flow.
    await this.input().press("Control+c");
    await this.input().press("Control+x");
    await expect.poll(async () => (await this.rows().allTextContents()).join("\n")).toMatch(/Save modified buffer/i);
    await this.input().press("y");
    await expect.poll(async () => (await this.rows().allTextContents()).join("\n")).toMatch(/file.*write/i);
    await this.input().press("Enter");
    await this.shouldHaveCompactPrompt();
  }
  async shouldHaveSavedFile(_path: string, contents: string): Promise<void> { await expect.poll(async () => readFile(this.editor!.path, "utf8").catch(() => "")).toBe(contents); }
  async requestRestart(): Promise<void> { await this.panel().getByRole("button", { name: "Restart terminal", exact: true }).click(); await expect(this.confirmation()).toBeVisible(); }
  async requestStop(): Promise<void> { await this.panel().getByRole("button", { name: "Stop terminal", exact: true }).click(); await expect(this.confirmation()).toBeVisible(); }
  private confirmation() { return this.page.getByRole("dialog", { name: /^(Restart|Stop) terminal\?$/ }); }
  async shouldHaveCompactRestartConfirmation(): Promise<void> {
    const dialog = this.confirmation();
    await expect(dialog.getByRole("button")).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Restart terminal", exact: true })).toBeVisible();
    await expect(dialog).not.toContainText("This ends");
  }
  async cancelConfirmation(): Promise<void> { await this.confirmation().getByRole("button", { name: "Cancel", exact: true }).click(); await expect(this.confirmation()).toHaveCount(0); }
  async dismissConfirmationOutside(): Promise<void> {
    const overlay = this.page.locator(".mantine-Modal-overlay:visible");
    await overlay.click({ position: { x: 5, y: 65 } });
    await expect(overlay).toHaveCount(0);
  }
  async confirmRestart(): Promise<void> { await this.confirmation().getByRole("button", { name: "Restart terminal", exact: true }).click(); await expect(this.confirmation()).toHaveCount(0); }
  async confirmStop(): Promise<void> { await this.confirmation().getByRole("button", { name: "Stop terminal", exact: true }).click(); await expect(this.confirmation()).toHaveCount(0); }
  async shouldBeStopped(): Promise<void> { await expect(this.terminal().getByText("Terminal stopped", { exact: true })).toBeVisible(); await expect(this.terminal().getByRole("button", { name: "Start terminal", exact: true })).toBeEnabled(); }
  async interrupt(): Promise<void> { await this.input().focus(); await this.input().press("Control+c"); }
  async shouldAcceptCommands(): Promise<void> { await this.run("printf 'after-interrupt\\n'"); await this.shouldShowOutputLine("after-interrupt"); }
}
