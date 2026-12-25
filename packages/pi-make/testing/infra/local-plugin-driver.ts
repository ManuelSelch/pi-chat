import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PiClient, createWebSocketTransport } from "@manuelselch/pi-sdk";
import { createPiServer, type PiServer, type RuntimeEvent } from "@manuelselch/pi-server";
import { FakeRuntimeAdapter } from "@manuelselch/pi-server/testing";
import { expect } from "vitest";
import WebSocket from "ws";
import { createPluginBuildLoader } from "../../src/host/plugins/build-loader.js";
import { configuredHostPlugins } from "../../src/host/plugins/local-sources.js";

const localId = "build-notes";
const contractId = "build-notes.summary";

class PausedRun extends FakeRuntimeAdapter {
  private running = false;
  private final?: { id: string; role: "assistant"; text: string };
  private readonly eventListeners = new Set<(event: RuntimeEvent) => void>();
  private release!: () => void;
  private readonly finished = new Promise<void>(resolve => { this.release = resolve; });
  private emitRun(event: RuntimeEvent) { for (const listener of this.eventListeners) listener(event); }
  override snapshot() { return { ...super.snapshot(), messages: this.final ? [this.final] : [], isStreaming: this.running }; }
  override subscribe(listener: (event: RuntimeEvent) => void) {
    this.eventListeners.add(listener);
    const stop = super.subscribe(listener);
    return () => { stop(); this.eventListeners.delete(listener); };
  }
  override async prompt() {
    this.running = true;
    const runId = "held-run";
    this.emitRun({ type: "runtimeStatus", status: "running" });
    this.emitRun({ type: "assistantDelta", runId, delta: "Before reload. " });
    await this.finished;
    this.emitRun({ type: "assistantDelta", runId, delta: "After reload." });
    this.final = { id: "final", role: "assistant", text: "Before reload. After reload." };
    this.emitRun({ type: "messageFinal", runId, message: this.final });
    this.running = false;
    this.emitRun({ type: "runtimeStatus", status: "idle" });
  }
  finish() { this.release(); }
}

export class LocalPluginDriver {
  private server?: PiServer;
  private readonly builds = createPluginBuildLoader();
  private readonly clients: PiClient[] = [];
  private readonly run = new PausedRun("stream-test");
  private stream?: { client: PiClient; sessionId: string; connectionId: string | undefined };
  private get config() { return join(this.root, "plugin-sources.json"); }
  private get repo() { return join(this.root, "separate-repo"); }

  constructor(private readonly root: string) {}
  static async create() { return new LocalPluginDriver(await mkdtemp(join(tmpdir(), "pi-chat-local-plugin-"))); }

  async start() {
    const discoverPlugins = configuredHostPlugins(this.config, ["browser", "bundled"], this.builds);
    this.server = await createPiServer({
      discoverPlugins, pluginPreferencesFile: join(this.root, "preferences.json"),
      catalogue: { homeDirectory: null, lister: { listAll: async () => [] } },
      pluginCatalog: [{ id: "bundled", name: "Bundled", description: "", defaultEnabled: true, host: true, web: false,
        load: async () => ({ createPlugin: () => ({ plugin: { id: "bundled", host: () => ({ setup() {} }) }, rpcContracts: [] }) }) }],
      runtime: this.run,
    });
    this.server.httpServer.listen(0, "127.0.0.1");
    await once(this.server.httpServer, "listening");
    await this.connect();
  }

  private async connect() {
    const port = (this.server!.httpServer.address() as AddressInfo).port;
    const client = new PiClient({ endpoint: `ws://127.0.0.1:${port}/ws`, transport: createWebSocketTransport(url => new WebSocket(url)) });
    this.clients.push(client);
    client.start();
    await expect.poll(() => client.getState().connection.phase).toBe("ready");
    return client;
  }

  async startStreaming() {
    const client = await this.connect();
    const [sessionId] = Object.keys(client.getState().sessions);
    if (!sessionId) throw new Error("Missing test stream session.");
    this.stream = { client, sessionId, connectionId: client.getState().connectionId };
    await client.prompt(sessionId, "Keep streaming");
    await this.shouldKeepStreaming();
  }

  async shouldKeepStreaming() {
    const { client, sessionId, connectionId } = this.stream!;
    await expect.poll(() => client.getState().sessions[sessionId]?.draft?.text).toBe("Before reload. ");
    expect(client.getState().sessions[sessionId]?.status).toBe("running");
    expect(client.getState().connectionId).toBe(connectionId);
  }

  async shouldFinishOnSameConnection() {
    const { client, sessionId, connectionId } = this.stream!;
    this.run.finish();
    await expect.poll(() => client.getState().sessions[sessionId]?.messages).toContainEqual(
      expect.objectContaining({ role: "assistant", text: "Before reload. After reload." }),
    );
    expect(client.getState().connectionId).toBe(connectionId);
  }

  async configureLocalPackage(id = localId) {
    await mkdir(join(this.repo, "dist"), { recursive: true });
    await writeFile(join(this.repo, "package.json"), JSON.stringify({
      type: "module", piPlugin: { id, name: "Build notes", description: "Local plugin", host: "./catalog/host", defaultEnabled: true },
      exports: { "./catalog/host": { import: "./dist/host.js" } },
    }));
    await writeFile(join(this.repo, "dist", "host.js"), `
      import { buildVersion } from "./helper.js";
      const parse = value => value;
      const contract = { id: "${contractId}", version: 1, methods: { inspect: { input: { parse }, output: { parse } } } };
      export function createPlugin() {
        return { plugin: { id: "${localId}", provides: [contract], host: () => ({
          setup(ctx) { ctx.provide(contract, { inspect: () => buildVersion }); }
        }) }, rpcContracts: [contract] };
      }
    `);
    await writeFile(this.config, JSON.stringify(["./separate-repo"]));
  }

  build(version: number) { return writeFile(join(this.repo, "dist", "helper.js"), `export const buildVersion = ${version};\n`); }
  breakBuild() { return writeFile(join(this.repo, "dist", "helper.js"), "export const buildVersion = ;"); }
  async rescan() { await this.clients[0]!.rescanPlugins(); }
  async enable() { await this.clients[0]!.enablePlugin(localId); }
  async reload() { await this.clients[0]!.restartPlugin(localId); }
  async shouldRejectScan(message: string) { await expect(this.rescan()).rejects.toMatchObject({ message }); }
  async shouldRejectReloadKeepingOldBuild() {
    await expect(this.reload()).rejects.toMatchObject({ message: "Could not load the new build. The previous build is still active." });
  }
  async shouldSeeLocalPlugin(enabled: boolean) {
    for (const client of this.clients) await expect.poll(() => client.getState().plugins.plugins.find(plugin => plugin.id === localId)).toMatchObject({
      enabled, status: enabled ? "active" : "disabled",
    });
  }
  async shouldKeepBundledGeneration() {
    for (const client of this.clients) expect(client.getState().plugins.plugins.find(plugin => plugin.id === "bundled")).toMatchObject({ status: "active", generation: 1 });
  }
  async shouldUseBuild(value: number) {
    const result = await this.clients[0]!.request("plugin.call", { contractId, contractVersion: 1, method: "inspect", input: null });
    expect(result.value).toBe(value);
  }
  async dispose() {
    this.run.finish();
    for (const client of this.clients.splice(0)) client.dispose();
    try { await this.server?.close(); }
    finally { await this.builds.close(); await rm(this.root, { recursive: true, force: true }); }
  }
}
