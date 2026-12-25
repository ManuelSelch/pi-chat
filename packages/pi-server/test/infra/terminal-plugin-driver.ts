import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { expect } from "vitest";
import WebSocket from "ws";
import * as pty from "node-pty";
import { PiClient, createWebSocketTransport } from "@manuelselch/pi-sdk";
import { createTerminalPlugin, terminalContract } from "../../../../plugins/terminal/dist/host/index.js";
import { MAX_HISTORY_BYTES, MAX_READ_BYTES, type TerminalState, type TerminalResult, type TerminalRead } from "../../../../plugins/terminal/dist/contract.js";
import { createPiServer, type PiServer } from "../../src/index.js";
import { FakeRuntimeAdapter } from "../../src/testing/fake-runtime-adapter.js";
import { v2Socket } from "./v2-socket.js";

export type TerminalOwnerEnd = "session-close" | "session-replace" | "plugin-disable" | "plugin-restart" | "server-shutdown";
type Session = "first" | "second";
const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const unwrap = <T>(result: TerminalResult<T>): T => { if (!result.ok) throw new Error(JSON.stringify(result.error)); return result.value; };
class Runtime extends FakeRuntimeAdapter {
  constructor(id: string, private readonly directory: string) { super(id); }
  override snapshot() { return { ...super.snapshot(), projectPath: this.directory }; }
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const outputDone = "OUTPUT_DONE";
const outputPhaseTimeoutMs = 5000;

async function withinOutputPhase<T>(phase: string, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const signal = AbortSignal.timeout(outputPhaseTimeoutMs);
  try { return await run(signal); }
  catch (error) {
    if (!signal.aborted) throw error;
    throw new Error(`Timed out ${phase} after ${outputPhaseTimeoutMs}ms`, { cause: error });
  }
}

export class TerminalPluginDriver {
  private server?: PiServer;
  private client?: PiClient;
  private root = "";
  private readonly ids = new Map<Session, string>();
  private readonly states = new Map<Session, TerminalState>();
  private readonly cursors = new Map<Session, number>();
  private readonly outputs = new Map<Session, string>();
  private readonly shellPids = new Map<Session, number>();
  private service?: { pid: number; port: number; child?: number };
  private failSpawn = false;
  private dropWrite = false;
  private dropId: string | null = null;
  private inputCalls = 0;
  private previousGeneration = "";
  private waiting?: Promise<unknown>;
  private readSettled = false;
  private completedOutputCursor = 0;
  private outputReads: TerminalRead[] = [];
  private shutdown = false;
  private orphanPid = 0;
  private relocate!: (id: string, path: string) => Promise<string>;
  private readonly spawned: number[] = [];
  private get rpc() { return this.client!.plugin(terminalContract); }
  private target(session: Session) { return { sessionId: this.ids.get(session)!, generation: this.states.get(session)!.generation }; }
  private path(session: Session, name = "") { return join(this.root, session, name); }

  async start(options: { enabled?: boolean } = {}): Promise<void> {
    this.root = await realpath(await mkdtemp(join(tmpdir(), "pi-terminal-")));
    let next = 0;
    const runtime = async (directory: string) => new Runtime(`terminal-runtime-${++next}`, directory);
    this.server = await createPiServer({
      runtimeFactory: { newSession: runtime, openSession: runtime, continueProject: runtime },
      catalogue: { homeDirectory: null, lister: { listAll: async () => [] } },
      pluginCatalog: [{ id: "terminal", name: "Terminal", description: "Test terminal", host: true, web: true, defaultEnabled: options.enabled !== false,
        load: async () => ({ createPlugin: services => {
          this.relocate = (id, path) => services.relocateSession(id, path);
          return { rpcContracts: [terminalContract], plugin: createTerminalPlugin(services, {
            spawn: (...args) => {
              if (this.failSpawn) { this.failSpawn = false; throw new Error("private spawn detail"); }
              const child = pty.spawn(...args);
              this.spawned.push(child.pid);
              return child;
            },
          }) };
        } }),
      }],
    });
    this.server.httpServer.listen(0, "127.0.0.1");
    await once(this.server.httpServer, "listening");
    const base = createWebSocketTransport(endpoint => new WebSocket(endpoint));
    this.client = new PiClient({ endpoint: `ws://127.0.0.1:${(this.server.httpServer.address() as AddressInfo).port}/ws`,
      transport: (endpoint, handlers) => {
        const connection = base(endpoint, { ...handlers, message: text => {
          const frame = JSON.parse(text) as { requestId?: string };
          if (frame.requestId && frame.requestId === this.dropId) { this.dropId = null; connection.close(); return; }
          handlers.message(text);
        } });
        return { ...connection, send: text => {
          const frame = JSON.parse(text) as { method: string; requestId: string; params?: { method?: string; input?: { data?: string } } };
          if (frame.method === "plugin.call" && frame.params?.method === "write" && frame.params.input?.data?.includes("uncertain-input")) {
            this.inputCalls++;
            if (this.dropWrite) { this.dropId = frame.requestId; this.dropWrite = false; }
          }
          connection.send(text);
        } };
      },
    });
    this.client.start();
    await expect.poll(() => this.client!.getState().connection.phase).toBe("ready");
  }
  async createTwoSessionsInDifferentProjects(): Promise<void> {
    for (const session of ["first", "second"] as const) {
      await mkdir(this.path(session));
      this.ids.set(session, await this.client!.createSession(this.path(session)));
    }
  }
  async openTerminal(session: Session): Promise<void> {
    const state = unwrap(await this.rpc.open({ sessionId: this.ids.get(session)! }));
    this.states.set(session, state);
    this.cursors.set(session, 0);
    await this.write(session, `printf '%s' $$ > shell.pid\r`);
    await expect.poll(async () => Number(await readFile(this.path(session, "shell.pid"), "utf8").catch(() => "0"))).toBeGreaterThan(0);
    this.shellPids.set(session, Number(await readFile(this.path(session, "shell.pid"), "utf8")));
  }
  private async write(session: Session, data: string) { return unwrap(await this.rpc.write({ ...this.target(session), data })); }
  private async read(session: Session, signal?: AbortSignal): Promise<TerminalRead> {
    const result = unwrap(await this.rpc.read({ ...this.target(session), cursor: this.cursors.get(session) ?? 0, wait: true }, { signal }));
    this.cursors.set(session, result.cursor);
    this.outputs.set(session, (this.outputs.get(session) ?? "") + result.data);
    return result;
  }
  private async outputUntil(session: Session, marker: string) {
    await expect.poll(async () => { await this.read(session); return this.outputs.get(session); }, { timeout: 5000 }).toContain(marker);
  }
  async shouldUseNamedProject(session: Session): Promise<void> {
    await this.write(session, "pwd > cwd.txt\r");
    await expect.poll(async () => (await readFile(this.path(session, "cwd.txt"), "utf8").catch(() => "")).trim()).toBe(this.path(session));
  }
  async shouldKeepIndependentShells(): Promise<void> {
    expect(this.shellPids.get("first")).not.toBe(this.shellPids.get("second"));
    await this.write("first", "export PI_TERMINAL_FIXTURE=first; cd /; printf 'first-only\\n'\r");
    await this.write("second", "printf '%s' \"${PI_TERMINAL_FIXTURE-unset}\" > env.txt\r");
    await expect.poll(async () => readFile(this.path("second", "env.txt"), "utf8").catch(() => "")).toBe("unset");
    await this.outputUntil("first", "first-only");
    await this.read("second");
    expect(this.outputs.get("second")).not.toContain("first-only");
    await this.write("first", `cd ${quote(this.path("first"))}\r`);
  }
  async shouldReuseShellOnRepeatedOpen(session: Session): Promise<void> {
    const generation = this.states.get(session)!.generation;
    const states = await Promise.all([this.rpc.open({ sessionId: this.ids.get(session)! }), this.rpc.open({ sessionId: this.ids.get(session)! })]);
    expect(states.map(state => unwrap(state).generation)).toEqual([generation, generation]);
  }
  async shouldRejectUnknownAndRawSessionIds(): Promise<void> {
    for (const sessionId of ["unknown", "terminal-runtime-1"])
      expect(await this.rpc.open({ sessionId })).toMatchObject({ ok: false, error: { code: "sessionUnavailable" } });
  }
  async shouldRejectCallerSuppliedCwdAndExecutable(): Promise<void> {
    const socket = await v2Socket(this.server!);
    try {
      await socket.initialize();
      for (const [index, extra] of [{ cwd: "/" }, { executable: "/bin/sh" }].entries()) {
        const id = `override-${index}`;
        socket.send("plugin.call", id, { contractId: "terminal", contractVersion: 1, method: "open", input: { sessionId: this.ids.get("first"), ...extra } });
        expect(await socket.response(id)).toMatchObject({ ok: false, error: { code: "operationFailed" } });
      }
    } finally { socket.socket.terminate(); }
  }
  async startService(session: Session): Promise<void> { await this.launchService(session, false); }
  private async launchService(session: Session, stubborn: boolean) {
    const childSource = `process.on('SIGTERM',()=>{});setInterval(()=>{},1000)`;
    const source = `const fs=require('node:fs'),http=require('node:http'),cp=require('node:child_process');${stubborn ? `const child=cp.spawn(process.execPath,['-e',${JSON.stringify(childSource)}],{stdio:'ignore'});` : "const child=null;"}const s=http.createServer((q,r)=>r.end('terminal-service'));s.listen(0,'127.0.0.1',()=>fs.writeFileSync(${JSON.stringify(this.path(session, "service.json"))},JSON.stringify({pid:process.pid,port:s.address().port,child:child?.pid,armed:process.listenerCount('SIGTERM')>0})));`;
    const forkOnTermination = stubborn ? `process.on('SIGTERM',()=>{const late=cp.spawn(process.execPath,['-e',${JSON.stringify(childSource)}],{stdio:'ignore'});fs.writeFileSync(${JSON.stringify(this.path(session, "late-child.pid"))},String(late.pid));process.exit(0)});` : "";
    await writeFile(this.path(session, "service.cjs"), source + forkOnTermination);
    await this.write(session, `${quote(process.execPath)} ${quote(this.path(session, "service.cjs"))} &\r`);
    await expect.poll(async () => readFile(this.path(session, "service.json"), "utf8").catch(() => "")).not.toBe("");
    const service = JSON.parse(await readFile(this.path(session, "service.json"), "utf8"));
    if (stubborn) expect(service.armed).toBe(true);
    this.service = service;
  }
  async sendInputAndLoseResponse(): Promise<void> {
    this.dropWrite = true;
    const call = this.rpc.write({ ...this.target("first"), data: "printf 'uncertain-input\\n' >> uncertain.txt\r" });
    await expect(call).rejects.toMatchObject({ outcome: "unknown" });
  }
  async reconnect(): Promise<void> {
    this.client!.stop(); this.client!.start();
    await expect.poll(() => this.client!.getState().connection.phase).toBe("ready");
  }
  async shouldKeepOriginalShellAndService(): Promise<void> {
    const current = unwrap(await this.rpc.open({ sessionId: this.ids.get("first")! }));
    expect(current.generation).toBe(this.states.get("first")!.generation);
    expect(alive(this.shellPids.get("first")!)).toBe(true);
    expect(await (await fetch(`http://127.0.0.1:${this.service!.port}`)).text()).toBe("terminal-service");
  }
  async shouldNotReplayInput(): Promise<void> {
    await expect.poll(async () => readFile(this.path("first", "uncertain.txt"), "utf8").catch(() => "")).toBe("uncertain-input\n");
    expect(this.inputCalls).toBe(1);
  }
  async restartTerminal(session: Session): Promise<void> {
    this.previousGeneration = this.states.get(session)!.generation;
    this.states.set(session, unwrap(await this.rpc.restart(this.target(session))));
  }
  async shouldRejectPreviousGenerationInputAndResize(): Promise<void> {
    const target = { sessionId: this.ids.get("first")!, generation: this.previousGeneration };
    const results = await Promise.all([this.rpc.write({ ...target, data: "exit\r" }), this.rpc.resize({ ...target, cols: 120, rows: 40 }), this.rpc.stop(target), this.rpc.restart(target)]);
    for (const result of results) expect(result).toMatchObject({ ok: false, error: { code: "staleGeneration" } });
    expect(unwrap(await this.rpc.open({ sessionId: target.sessionId })).status).toBe("running");
  }
  async shouldKeepOtherSessionUsable(): Promise<void> { await this.shouldUseNamedProject("second"); }
  async beginWaitingForOutput(): Promise<void> {
    await withinOutputPhase("draining terminal output before an idle read", async signal => {
      while ((await this.read("first", signal)).data) { /* drain before installing an idle read */ }
    });
    this.readSettled = false;
    this.waiting = this.rpc.read({ ...this.target("first"), cursor: this.cursors.get("first")!, wait: true })
      .catch(error => error).finally(() => { this.readSettled = true; });
  }
  async shouldCompleteOtherRequestsWhileReadWaits(): Promise<void> {
    await this.client!.request("session.snapshot", {}, this.ids.get("second")!);
    expect(this.readSettled, "chat snapshot should finish before the idle read").toBe(false);
    const state = unwrap(await this.rpc.open({ sessionId: this.ids.get("first")! }));
    expect(this.readSettled, "reopening the terminal should finish before the idle read").toBe(false);
    expect(state.generation).toBe(this.states.get("first")!.generation);
    await this.write("first", "printf 'nonblocking\\n'\r");
  }
  async produceOutputBeyondRetentionLimit(): Promise<void> {
    await this.waiting;
    const line = "🧪é\u001b[32mOK\u001b[0m\n";
    const repetitions = Math.ceil(MAX_HISTORY_BYTES / Buffer.byteLength(line)) + 1024;
    // Keep the command in the foreground so the shell cannot append a prompt during replay.
    await writeFile(this.path("first", "output.cjs"), `process.stdout.write(${JSON.stringify(line)}.repeat(${repetitions}) + ${JSON.stringify(outputDone)}); process.stdin.resume();`);
    await this.write("first", `${quote(process.execPath)} output.cjs\r`);
    // Read an independent cursor so the stale cursor remains available for the gap assertion.
    await withinOutputPhase(`waiting for ${outputDone}`, async signal => {
      let cursor = this.cursors.get("first")!;
      let tail = "";
      for (;;) {
        const output = unwrap(await this.rpc.read({ ...this.target("first"), cursor, wait: true }, { signal }));
        cursor = output.cursor;
        const data = (output.historyGap ? "" : tail) + output.data;
        if (data.includes(outputDone)) {
          this.completedOutputCursor = cursor;
          return;
        }
        tail = data.slice(1 - outputDone.length);
      }
    });
  }
  async shouldBoundOutputAndReportHistoryGap(): Promise<void> {
    this.outputReads = [];
    await withinOutputPhase("replaying retained terminal output", async signal => {
      let cursor = 0;
      while (cursor < this.completedOutputCursor) {
        const output = unwrap(await this.rpc.read({ ...this.target("first"), cursor, wait: false }, { signal }));
        this.outputReads.push(output);
        expect(Buffer.byteLength(output.data)).toBeLessThanOrEqual(MAX_READ_BYTES);
        expect(output.cursor, "retained output should advance the read cursor").toBeGreaterThan(cursor);
        cursor = output.cursor;
      }
    });
    expect(this.outputReads[0]!.historyGap).toBe(true);
    const data = this.outputReads.map(value => value.data).join("");
    expect(data).toContain(outputDone);
    expect(Buffer.byteLength(data)).toBeLessThanOrEqual(MAX_HISTORY_BYTES);
  }
  async shouldPreserveUnicodeAndAnsiAcrossChunks(): Promise<void> {
    const data = this.outputReads.map(value => value.data).join("");
    expect(data).not.toContain("\ufffd");
    expect(data).toContain("🧪é\u001b[32mOK\u001b[0m");
  }
  async shouldGiveTwoReadersIndependentCursors(): Promise<void> {
    const input = { ...this.target("first"), cursor: 0, wait: true };
    const outputs = await Promise.all([this.rpc.read(input), this.rpc.read(input)]);
    expect(outputs[0]).toEqual(outputs[1]);
  }
  async startServiceWithStubbornChild(session: Session): Promise<void> { await this.launchService(session, true); }
  async endOwner(action: TerminalOwnerEnd): Promise<void> {
    if (action === "session-close") await this.client!.closeSession(this.ids.get("first")!);
    else if (action === "session-replace") await this.relocate(this.ids.get("first")!, this.path("second"));
    else if (action === "plugin-disable") await this.client!.disablePlugin("terminal");
    else if (action === "plugin-restart") await this.client!.restartPlugin("terminal");
    else { await this.server!.close(); this.shutdown = true; }
  }
  async shouldReleaseAffectedShellsAndChildren(action: TerminalOwnerEnd): Promise<void> {
    await expect.poll(() => alive(this.shellPids.get("first")!), { timeout: 3000 }).toBe(false);
    // Quiescence may prevent the fork entirely; if it happened, it must be gone.
    const lateChild = Number(await readFile(this.path("first", "late-child.pid"), "utf8").catch(() => "0"));
    const pids = [this.shellPids.get("first")!, this.service!.pid, this.service!.child!];
    if (lateChild) pids.push(lateChild);
    if (!action.startsWith("session-")) pids.push(this.shellPids.get("second")!);
    await expect.poll(() => pids.filter(alive), { timeout: 3000 }).toEqual([]);
    await expect.poll(async () => fetch(`http://127.0.0.1:${this.service!.port}`, { signal: AbortSignal.timeout(200) }).then(() => false, () => true)).toBe(true);
  }
  // Transport settlement also permits orderly socket closure. Host-side prompt
  // wakeup is verified without a socket or elapsed timeout in pending-read.test.ts.
  async shouldSettlePendingReads(): Promise<void> { await this.waiting; }
  async shouldRespectUnaffectedSessions(action: TerminalOwnerEnd): Promise<void> {
    if (action.startsWith("session-")) await this.shouldUseNamedProject("second");
    else expect(alive(this.shellPids.get("second")!)).toBe(false);
  }
  async exitShellWithOrphanedChild(): Promise<void> {
    const child = "process.on('SIGHUP',()=>{});process.on('SIGTERM',()=>{});setInterval(()=>{},1000)";
    const source = `const cp=require('node:child_process'),fs=require('node:fs');const child=cp.spawn(process.execPath,['-e',${JSON.stringify(child)}],{stdio:'ignore'});child.unref();fs.writeFileSync(${JSON.stringify(this.path("first", "orphan.pid"))},String(child.pid));`;
    await writeFile(this.path("first", "orphan.cjs"), source);
    await this.write("first", `${quote(process.execPath)} orphan.cjs; exit\r`);
    await expect.poll(async () => Number(await readFile(this.path("first", "orphan.pid"), "utf8").catch(() => "0"))).toBeGreaterThan(0);
    this.orphanPid = Number(await readFile(this.path("first", "orphan.pid"), "utf8"));
  }
  async shouldReleaseOrphanAndRemainStopped(): Promise<void> {
    await expect.poll(() => alive(this.orphanPid), { timeout: 3000 }).toBe(false);
    await expect.poll(() => alive(this.shellPids.get("first")!), { timeout: 3000 }).toBe(false);
    const state = unwrap(await this.rpc.open({ sessionId: this.ids.get("first")! }));
    expect(state.status).toBe("stopped");
    expect(state.generation).toBe(this.states.get("first")!.generation);
  }
  async shouldRejectDisabledTerminalCalls(): Promise<void> {
    await expect(this.rpc.open({ sessionId: this.ids.get("first")! })).rejects.toMatchObject({ code: "contractUnavailable" });
    expect(this.shellPids.size).toBe(0);
  }
  async enablePlugin(): Promise<void> { await this.client!.enablePlugin("terminal"); }
  async failNextShellStart(): Promise<void> { this.failSpawn = true; }
  async shouldReportStartFailureWithoutLeakingProcesses(): Promise<void> {
    expect(await this.rpc.open({ sessionId: this.ids.get("first")! })).toMatchObject({ ok: false, error: { code: "startFailed" } });
    expect(this.spawned).toEqual([]);
  }
  async dispose(): Promise<void> {
    this.client?.dispose();
    try { if (!this.shutdown) await this.server?.close(); }
    finally { if (this.root) await rm(this.root, { recursive: true, force: true }); }
  }
}
