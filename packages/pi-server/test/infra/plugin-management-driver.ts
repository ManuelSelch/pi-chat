import { createServer, type Server } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import WebSocket from "ws";
import { expect } from "vitest";
import { PiClient, createWebSocketTransport, type PluginSnapshot } from "@manuelselch/pi-sdk";
import { ChatApplicationService } from "../../src/application/chat-application-service.js";
import { ProjectSessionService } from "../../src/projects/project-session-service.js";
import { WebSocketTransport } from "../../src/transport/websocket-transport.js";
import type { PluginManagement } from "../../src/transport/plugin-management.js";
import { PluginPreferenceStore } from "../../src/plugins/preferences.js";

/** A structural manager double: transport integration does not depend on bootstrap wiring. */
class Management implements PluginManagement {
  private state: PluginSnapshot = { revision: 0, plugins: [{ id: "example", name: "Example", description: "Bundled example", enabled: false, status: "disabled", generation: 0 }] };
  readonly listeners = new Set<(value: PluginSnapshot) => void>();
  mutations = 0;
  fail = false;
  constructor(private readonly store: PluginPreferenceStore) {}
  async restore() { if ((await this.store.load()).example) await this.enable("example"); }
  snapshot() { return this.state; }
  subscribe(listener: (value: PluginSnapshot) => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  enable(id: string) { return this.change(id, true); }
  disable(id: string) { return this.change(id, false); }
  restart(id: string) { return this.change(id, this.state.plugins[0]!.enabled); }
  async change(id: string, enabled: boolean) {
    if (this.fail) throw new Error("secret=private /private/server/plugins/example.ts");
    if (id !== "example") throw new Error("Unknown plugin /private/catalog.json");
    await this.store.save({ [id]: enabled });
    ++this.mutations;
    this.state = { revision: this.state.revision + 1, plugins: [{ ...this.state.plugins[0]!, enabled, status: enabled ? "active" : "disabled", generation: this.state.plugins[0]!.generation + (enabled ? 1 : 0) }] };
    for (const listener of this.listeners) listener(this.state);
    return this.state;
  }
  failSnapshot() {
    this.state = { revision: this.state.revision + 1, plugins: [{ ...this.state.plugins[0]!, status: "failed", error: "secret=private /private/server/plugins/example.ts" }] };
    for (const listener of this.listeners) listener(this.state);
  }
}

export class PluginManagementDriver {
  readonly clients: PiClient[] = [];
  readonly manager: Management;
  private http!: Server;
  private transport!: WebSocketTransport;
  constructor(path: string) { this.manager = new Management(new PluginPreferenceStore(path)); }
  async start() {
    await this.manager.restore();
    const unavailable = async () => { throw new Error("No session required"); };
    const chat = new ChatApplicationService(undefined, { continueProject: unavailable, openSession: unavailable, newSession: unavailable }, new ProjectSessionService({ listAll: async () => [] }, undefined, undefined, undefined, null));
    this.http = createServer();
    this.transport = new WebSocketTransport(this.http, chat, undefined, undefined, undefined, this.manager);
    this.http.listen(0, "127.0.0.1");
    await once(this.http, "listening");
  }
  async connect(capabilities: ("pluginManagement")[] = ["pluginManagement"]) {
    const client = new PiClient({ endpoint: `ws://127.0.0.1:${(this.http.address() as AddressInfo).port}/ws`, transport: createWebSocketTransport(url => new WebSocket(url)), capabilities });
    this.clients.push(client); client.start();
    await expect.poll(() => client.getState().connection.phase).toBe("ready");
    return client;
  }
  async reconnect(client: PiClient) { client.start(); await expect.poll(() => client.getState().connection.phase).toBe("ready"); }
  async dispose() {
    for (const client of this.clients) client.dispose();
    await this.transport?.close();
    if (this.http?.listening) await new Promise<void>(resolve => this.http.close(() => resolve()));
  }
}
