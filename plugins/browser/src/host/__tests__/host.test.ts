import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { HostPluginContext, RemoteContractImplementation } from "@manuelselch/pi-sdk/plugins";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPlugin } from "../../catalog/host.js";
import { previewContract } from "../../contract.js";
import { projectWidgetContract } from "../../project-widget-contract.js";

type Tool = {
  name: string;
  execute(id: string, input: object, signal: AbortSignal | undefined, update: undefined, context: ExtensionContext): Promise<{ details: unknown }>;
};

let root: string;
let project: string;
let fixture: ReturnType<typeof setup>;
const empty = { previews: [], reveal: null };
const foreground = `exec ${quote(process.execPath)} -e 'setInterval(() => {}, 1000)'`;

function quote(value: string) { return `'${value.replaceAll("'", "'\\''")}'`; }

function setup() {
  const active = new Set(["one", "two"]);
  const abort = new AbortController();
  const tools = new Map<string, Tool>();
  let ended!: (id: string) => void;
  let cleanup!: () => void | Promise<void>;
  let rpc!: RemoteContractImplementation<typeof previewContract>;
  const unsubscribe = vi.fn();
  const { plugin, rpcContracts, sessionTools } = createPlugin({
    async getSession(id) {
      if (!active.has(id)) throw new Error("Unavailable");
      return { projectPath: project };
    },
    getSessions: vi.fn(),
    withSessionScope: vi.fn(),
    onSessionEnded(listener) { ended = listener; return unsubscribe; },
  });
  plugin.host().setup({
    signal: abort.signal,
    onCleanup: (fn: typeof cleanup) => { cleanup = fn; },
    provide: (contract: typeof previewContract, handlers: typeof rpc) => { if (contract.id === previewContract.id) rpc = handlers; },
  } as HostPluginContext);
  sessionTools({ registerTool: (tool: Tool) => { tools.set(tool.name, tool); } } as unknown as ExtensionAPI, {
    signal: abort.signal,
    viewSessionId: nativeId => active.has(nativeId.slice(7)) ? nativeId.slice(7) : undefined,
    relocateWhenIdle: vi.fn(), startSession: vi.fn(),
  });
  const call = (sessionId: string, name: string, input: object = {}, signal?: AbortSignal) => tools.get(name)!.execute("call", input, signal, undefined, {
    cwd: project, sessionManager: { getSessionId: () => `native:${sessionId}` },
  } as ExtensionContext);
  const start = (sessionId: string, name: string, input = {}, signal?: AbortSignal) => call(sessionId, "previews_start", {
    cwd: ".", name, command: foreground, url: "http://127.0.0.1:4173/", ...input,
  }, signal);
  return {
    rpc, rpcContracts, call, start, unsubscribe,
    end(id: string) { active.delete(id); ended(id); },
    async dispose() { abort.abort(); await cleanup(); },
  };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pi-previews-"));
  project = join(root, "project");
  await mkdir(project);
  fixture = setup();
});
afterEach(async () => { await fixture.dispose(); await rm(root, { recursive: true, force: true }); });

it("exposes only the remote snapshot and scoped stop, registering previews through native tools", async () => {
  expect(fixture.rpcContracts).toEqual([previewContract, projectWidgetContract]);
  expect(previewContract.id).toBe("browser.previews");
  expect(Object.keys(previewContract.methods)).toEqual(["list", "stop"]);

  await fixture.start("one", "Frontend");
  const first = await fixture.rpc.list({ sessionId: "one" });
  const id = first.previews[0]!.id;
  expect(first).toEqual({ previews: [{ id, name: "Frontend", url: "http://127.0.0.1:4173/" }], reveal: { id, token: expect.any(String) } });

  await fixture.start("one", "Frontend", { cwd: project });
  const reuse = await fixture.rpc.list({ sessionId: "one" });
  expect(reuse.previews).toEqual(first.previews);
  expect(reuse.reveal).toEqual({ id, token: expect.not.stringMatching(first.reveal!.token) });

  await fixture.start("one", "Docs", { url: "http://localhost:4174/docs" });
  const both = await fixture.rpc.list({ sessionId: "one" });
  expect(both.previews.map(preview => preview.name)).toEqual(["Frontend", "Docs"]);
  expect(both.reveal?.id).toBe(both.previews[1]!.id);
  expect(await fixture.call("one", "previews_list")).toHaveProperty("details", both);

  await fixture.call("one", "previews_open", { id });
  expect((await fixture.rpc.list({ sessionId: "one" })).reveal).toEqual({ id, token: expect.not.stringMatching(reuse.reveal!.token) });

  expect(await fixture.rpc.list({ sessionId: "two" })).toEqual(empty);
  await fixture.start("two", "Frontend");
  const other = await fixture.rpc.list({ sessionId: "two" });
  expect(other.previews[0]!.id).not.toBe(id);
  expect(await fixture.rpc.stop({ sessionId: "two", id })).toBe(false);
  await fixture.call("two", "previews_open", { id });
  expect(await fixture.rpc.list({ sessionId: "two" })).toEqual(other);

  expect(await fixture.rpc.stop({ sessionId: "one", id: both.previews[1]!.id })).toBe(true);
  expect((await fixture.rpc.list({ sessionId: "one" })).reveal?.id).toBe(id);
  expect(await fixture.call("one", "previews_stop", { id })).toHaveProperty("details", true);
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);
  expect(await fixture.rpc.list({ sessionId: "two" })).toEqual(other);
});

it("opens multiple mockup URLs on the same owned process and removes all its tabs on stop", async () => {
  const command = `exec ${quote(process.execPath)} -e 'require("node:fs").appendFileSync("starts", "start"); setInterval(() => {}, 1000)'`;
  await fixture.start("one", "Overview", { command, url: "http://localhost:4173/overview" });
  await fixture.start("one", "Compact", { command, url: "http://localhost:4173/compact" });

  const tabs = (await fixture.rpc.list({ sessionId: "one" })).previews;
  expect(tabs.map(tab => tab.name)).toEqual(["Overview", "Compact"]);
  expect(await readFile(join(project, "starts"), "utf8")).toBe("start");

  expect(await fixture.rpc.stop({ sessionId: "one", id: tabs[1]!.id })).toBe(true);
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);
});

it("rejects unsafe URLs and paths, including a symlink out of the trusted cwd", async () => {
  await symlink(root, join(project, "outside"));

  for (const input of [{ cwd: ".." }, { cwd: "outside" }, { url: "https://example.com" }, { url: "http://user:pass@localhost:4173" }]) {
    const result = await fixture.start("one", "Blocked", input);
    expect(result.details).toBeUndefined();
  }
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);
});

it("drops failed starts and removes exited processes without clearing a newer reveal", async () => {
  await fixture.start("one", "Failed", { command: "exit 12" });
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);

  const exitFile = join(project, "exit");
  const command = `exec ${quote(process.execPath)} -e 'setInterval(() => { if (require("node:fs").existsSync("exit")) process.exit(0); }, 20)'`;
  await fixture.start("one", "Temporary", { command });
  await fixture.start("one", "Retained");
  const { reveal } = await fixture.rpc.list({ sessionId: "one" });
  expect(reveal?.id).toBeTruthy();

  await writeFile(exitFile, "");
  await vi.waitFor(async () => {
    const remaining = await fixture.rpc.list({ sessionId: "one" });
    expect(remaining.previews.map(entry => entry.name)).toEqual(["Retained"]);
    expect(remaining.reveal).toEqual(reveal);
  });
});

it("cleans up real processes on session end and plugin teardown with no replay", async () => {
  const command = (file: string) => `exec ${quote(process.execPath)} -e 'require("node:fs").writeFileSync("${file}", String(process.pid)); setInterval(() => {}, 1000)'`;
  await fixture.start("one", "First", { command: command("first.pid") });
  await fixture.start("two", "Second", { command: command("second.pid") });
  const pid = (file: string) => vi.waitFor(async () => Number(await readFile(join(project, file), "utf8")));
  const first = await pid("first.pid");
  const second = await pid("second.pid");

  fixture.end("one");
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);
  await vi.waitFor(() => expect(() => process.kill(first, 0)).toThrow(/ESRCH/));
  expect(() => process.kill(second, 0)).not.toThrow();

  await fixture.dispose();
  expect(fixture.unsubscribe).toHaveBeenCalledOnce();
  expect(() => process.kill(second, 0)).toThrow(/ESRCH/);
  fixture = setup();
  expect(await fixture.rpc.list({ sessionId: "two" })).toEqual(empty);
});

it("confirms stop after both the foreground process and its worker exit", async () => {
  await writeFile(join(project, "server.cjs"), `
    const { spawn } = require('node:child_process');
    const worker = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    process.on('SIGTERM', () => {});
    worker.on('exit', () => process.exit());
    require('node:fs').writeFileSync('group.pids', JSON.stringify([process.pid, worker.pid]));
  `);
  await fixture.start("one", "With worker", { command: `exec ${quote(process.execPath)} server.cjs` });
  const pids = await vi.waitFor(async () => JSON.parse(await readFile(join(project, "group.pids"), "utf8")) as number[]);
  const { previews: [preview] } = await fixture.rpc.list({ sessionId: "one" });

  expect(await fixture.rpc.stop({ sessionId: "one", id: preview!.id })).toBe(true);
  for (const pid of pids) expect(() => process.kill(pid, 0)).toThrow(/ESRCH/);
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);
});

it("does not reveal a start revoked by turn cancellation or session closure", async () => {
  const turn = new AbortController();
  const cancelled = fixture.start("one", "Cancelled", {}, turn.signal);
  turn.abort();
  expect((await cancelled).details).toBeUndefined();
  expect(await fixture.rpc.list({ sessionId: "one" })).toEqual(empty);

  const ended = fixture.start("two", "Ended");
  fixture.end("two");
  expect((await ended).details).toBeUndefined();
  expect(await fixture.rpc.list({ sessionId: "two" })).toEqual(empty);
});
