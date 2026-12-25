import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { expect } from "vitest";
import { requestOperation, readConfig, readOperation, readRunning, discover, type LaunchConfig } from "../../../src/host/lifecycle/service.mjs";

/** Real detached Node helpers, real HTTP listeners, isolated state and synthetic npm/build policy. */
export class LifecycleProcessDriver {
  private root = mkdtempSync(join(tmpdir(), "pi-chat-lifecycle-"));
  private state = join(this.root, "state");
  private npm = join(this.root, "npm.mjs");
  private config!: LaunchConfig;
  private originalPid?: number;
  private operation?: string;
  private foreign?: ReturnType<typeof createServer>;
  private pluginSettings?: { revisions: Record<string, string>; values: Record<string, Record<string, string>> };
  private readonly credential = "sample-private-plugin-credential";

  async setup() {
    const socket = createServer();
    await new Promise<void>(done => socket.listen(0, "127.0.0.1", done));
    const address = socket.address();
    if (!address || typeof address === "string") throw new Error("No fixture port");
    const port = address.port;
    await new Promise<void>(done => socket.close(() => done()));
    const home = join(this.root, "checkout with spaces");
    mkdirSync(join(home, "dist/host"), { recursive: true });
    this.config = { home, port, cwd: this.root, nodePath: process.execPath };
    writeFileSync(join(home, "package.json"), '{"type":"module"}');
    writeFileSync(this.npm, `import { appendFileSync, existsSync } from 'node:fs';
appendFileSync('stages', process.argv.slice(2).join(' ') + '\\n');
if (existsSync('fail-install') && process.argv[2] === 'ci') { console.error('registry unavailable'); process.exit(1); }
if (existsSync('fail-build') && process.argv[2] === 'run') { console.error('compile failed'); process.exit(1); }
if (existsSync('hold-build') && process.argv[2] === 'run') {
  appendFileSync('build-held', '1');
  while (!existsSync('release-build')) await new Promise(done => setTimeout(done, 25));
}
console.error('nonfatal build warning');
`);
    const serviceUrl = new URL("../../../src/host/lifecycle/service.mjs", import.meta.url).href;
    writeFileSync(join(home, "dist/host/index.js"), `import { requestOperation } from ${JSON.stringify(serviceUrl)};
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
const chunks = [];
if (process.argv.includes('--desktop-plugin-settings')) for await (const chunk of process.stdin) chunks.push(chunk);
const settings = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
if (existsSync('fail-start')) { console.error('startup exploded'); process.exit(1); }
const server = createServer(async (req, res) => {
if (req.url === '/request-restart') {
await requestOperation(${JSON.stringify(this.state)}, 'restart', ${JSON.stringify(this.config)}, ${JSON.stringify(this.npm)});
res.end('queued'); return;
}
res.setHeader('Content-Type', 'application/json');
if (req.url === '/fixture/plugin-settings') {
  const credential = ${JSON.stringify(this.credential)};
  res.end(JSON.stringify({ received: settings.values?.example?.key === credential,
    leaked: JSON.stringify(process.env).includes(credential) || process.argv.some(arg => arg.includes(credential)) }));
  return;
}
res.end(JSON.stringify(req.url === '/api/pi-chat/instance' ? { id: process.env.PI_CHAT_INSTANCE_ID, pid: process.pid } : { ok: true }));
});
server.listen(Number(process.env.PI_CHAT_PORT), '127.0.0.1');
process.on('SIGTERM', () => server.close(() => process.exit(0)));
`);
  }
  private async until(check: () => boolean | Promise<boolean>) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) { if (await check()) return; await delay(25); }
    throw new Error(`Lifecycle fixture timed out: ${JSON.stringify(readOperation(this.state))}`);
  }
  async start() {
    await this.run("start");
    this.shouldSucceed();
    this.originalPid = readRunning(this.state)!.pid;
  }
  async run(action: "start" | "stop" | "restart" | "replace") {
    this.operation = await requestOperation(this.state, action, this.config, this.npm, this.pluginSettings);
    await this.until(() => {
      const operation = readOperation(this.state);
      return !!operation && operation.id === this.operation && ["succeeded", "failed"].includes(operation.phase);
    });
  }
  async crashServer() {
    const pid = readRunning(this.state)!.pid;
    process.kill(pid, "SIGKILL");
    await this.until(() => { try { process.kill(pid, 0); return false; } catch { return true; } });
  }
  usePrebuilt() { this.config = { ...this.config, prebuilt: true }; }
  savePluginCredential() {
    this.pluginSettings = { revisions: { example: "test-revision" }, values: { example: { key: this.credential } } };
  }
  async shouldHavePrivatePluginCredential() {
    const response = await fetch(`http://127.0.0.1:${this.config.port}/fixture/plugin-settings`);
    expect(await response.json()).toEqual({ received: true, leaked: false });
    expect(readRunning(this.state)).toMatchObject({ pluginSettingsRevisions: { example: "test-revision" } });
  }
  shouldNotPersistPluginCredential() {
    for (const name of ["config.json", "running.json", "operation.json", "operation.log", "server.log"])
      expect(readFileSync(join(this.state, name), "utf8")).not.toContain(this.credential);
  }
  shouldNotBuild() { expect(existsSync(join(this.config.home, "stages"))).toBe(false); }
  failBuild() { writeFileSync(join(this.config.home, "fail-build"), "1"); }
  failInstall() { writeFileSync(join(this.config.home, "fail-install"), "1"); }
  failStartup() { writeFileSync(join(this.config.home, "fail-start"), "1"); }
  useDifferentCallerCheckout() { this.config = { ...this.config, home: "/not/the/registered/checkout", cwd: "/different/project" }; }
  shouldHideTerminalStatusUntilUnlocked() {
    mkdirSync(join(this.state, "lifecycle-lock"), { recursive: true });
    writeFileSync(join(this.state, "lifecycle-lock/owner.json"), JSON.stringify({ pid: process.pid }));
    try {
      for (const phase of ["succeeded", "failed"]) {
        writeFileSync(join(this.state, "operation.json"), JSON.stringify({ id: "test", phase, message: "Done" }));
        expect(readOperation(this.state)?.phase).toBe("finishing");
      }
    } finally {
      rmSync(join(this.state, "lifecycle-lock"), { recursive: true, force: true });
    }
    expect(readOperation(this.state)?.phase).toBe("failed");
  }
  async holdOperation() {
    writeFileSync(join(this.config.home, "hold-build"), "1");
    this.operation = await requestOperation(this.state, "restart", this.config, this.npm);
    await this.until(() => existsSync(join(this.config.home, "build-held")));
  }
  async shouldRejectConcurrentOperation() {
    await expect(requestOperation(this.state, "stop", this.config, this.npm)).rejects.toThrow("lock");
  }
  async shouldFinishPendingOperation() {
    writeFileSync(join(this.config.home, "release-build"), "1");
    await this.until(() => readOperation(this.state)?.phase === "succeeded");
  }
  async restartFromShortLivedCaller() {
    const module = new URL("../../../src/host/lifecycle/service.mjs", import.meta.url).href;
    const code = `import { requestOperation } from ${JSON.stringify(module)};
await requestOperation(${JSON.stringify(this.state)}, 'restart', ${JSON.stringify(this.config)}, ${JSON.stringify(this.npm)});
process.exit(0);`;
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: "pipe" });
    await new Promise<void>((done, reject) => { child.once("error", reject); child.once("exit", code => code === 0 ? done() : reject(new Error("Requester failed"))); });
    await this.until(() => readOperation(this.state)?.phase === "succeeded" && readRunning(this.state)?.pid !== this.originalPid);
  }
  async restartFromHostedSession() {
    await fetch(`http://127.0.0.1:${this.config.port}/request-restart`);
    await this.until(() => readOperation(this.state)?.phase === "succeeded" && readRunning(this.state)?.pid !== this.originalPid);
  }
  async occupyPort() {
    this.foreign = createHttpServer((_request, response) => { response.writeHead(404, { connection: "close" }); response.end(); });
    await new Promise<void>(done => this.foreign!.listen(this.config.port, "127.0.0.1", done));
  }
  corruptPid() {
    writeFileSync(join(this.state, "running.json"), JSON.stringify({ pid: 0, id: "invalid" }));
  }
  replacePidWithUnrelatedProcess() {
    writeFileSync(join(this.state, "running.json"), JSON.stringify({ pid: process.pid, id: "not-this-server" }));
  }
  leaveStaleLock() {
    mkdirSync(join(this.state, "lifecycle-lock"), { recursive: true });
    writeFileSync(join(this.state, "lifecycle-lock/owner.json"), JSON.stringify({ pid: this.originalPid }));
  }
  shouldSucceed() { expect(readOperation(this.state)?.phase).toBe("succeeded"); }
  shouldFail(message: string) {
    expect(readOperation(this.state)).toMatchObject({ phase: "failed", message: expect.stringContaining(message) });
  }
  async shouldKeepOriginalServer() {
    expect((await discover(this.state))?.pid).toBe(this.originalPid);
  }
  async shouldHaveReplacement() {
    const running = await discover(this.state);
    expect(running).toBeDefined();
    expect(running!.pid).not.toBe(this.originalPid);
  }
  shouldRememberExplicitStop(stopped: boolean) { expect(existsSync(join(this.state, "stopped.json"))).toBe(stopped); }
  shouldRetainLaunchIntent() { expect(readConfig(this.state)).toBeDefined(); }
  shouldLog(message: string, file = "operation.log") { expect(readFileSync(join(this.state, file), "utf8")).toContain(message); }
  shouldHaveInstalledThenBuilt() {
    const config = readConfig(this.state)!;
    expect(readFileSync(join(config.home, "stages"), "utf8").trim().split("\n").slice(-2)).toEqual(["ci", "run build"]);
  }
  async dispose() {
    if (existsSync(join(this.config.home, "hold-build"))) writeFileSync(join(this.config.home, "release-build"), "1");
    // Wait for a detached helper even after assertion failure before removing its files.
    if (existsSync(join(this.state, "lifecycle-lock"))) await this.until(() => !existsSync(join(this.state, "lifecycle-lock")));
    const running = readRunning(this.state);
    if (running && running.pid !== process.pid) {
      try { process.kill(running.pid, "SIGTERM"); } catch { /* Already stopped. */ }
      await this.until(() => { try { process.kill(running.pid, 0); return false; } catch { return true; } });
    }
    // Restore the original child's cleanup if a safety test replaced its record.
    if (this.originalPid && this.originalPid !== running?.pid) {
      try { process.kill(this.originalPid, "SIGTERM"); } catch { /* Already stopped. */ }
    }
    if (this.foreign) await new Promise<void>(done => this.foreign!.close(() => done()));
    rmSync(this.root, { recursive: true, force: true });
  }
}
