import type { Server, IncomingMessage } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import { snapshotSchema, operationSchemas, type Capability, type ServerMessage, type Event, type Request } from "@manuelselch/pi-sdk/protocol";
import type { ScopedSession, SessionScope } from "../application/session-scope.js";
import type { CancellationSignal } from "@manuelselch/pi-sdk";
import { ChatApplicationService } from "../application/chat-application-service.js";
import { ServerPublisher } from "./server-publisher.js";
import { executeOperation } from "./command-handler.js";
import { V2Connection, type V2Execution } from "./v2-connection.js";
import type { FileLogger } from "../logging/file-logger.js";
import { DEFAULT_SLOW_REQUEST_MS } from "../logging/diagnostics.js";
import type { AttachmentResolver } from "../runtime/contracts.js";
import type { PluginRpc } from "./plugin-rpc.js";
import type { PluginManagement } from "../plugins/catalog.js";
import { publicPluginSnapshot } from "./plugin-management.js";

type ExecutableRequest = Exclude<Request, Request<"server.initialize">>;
const MAX_FRAME_BYTES = 16_777_216;
const MAX_SEND_BYTES = 16_777_216;
/** Only same-origin browsers may use this private, proxy-authenticated endpoint. */
function validOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (!origin) return true; // Native/CLI clients do not send browser Origin.
  try {
    const url = new URL(origin);
    return ["http:", "https:"].includes(url.protocol) && url.host.toLowerCase() === request.headers.host?.toLowerCase() && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
  } catch { return false; }
}
export class WebSocketTransport {
  private readonly server: WebSocketServer;
  private readonly connections = new Map<WebSocket, { connection: V2Connection; capabilities: readonly Capability[] }>();
  private readonly publisher: ServerPublisher;
  private readonly unsubscribe: () => void;
  private readonly unsubscribePlugins?: () => void;
  constructor(httpServer: Server, private readonly chat: ChatApplicationService, private readonly logger?: FileLogger, private readonly pluginRpc?: PluginRpc, private readonly resolveAttachments?: AttachmentResolver, private readonly pluginManagement?: PluginManagement, private readonly slowRequestMs = DEFAULT_SLOW_REQUEST_MS) {
    this.server = new WebSocketServer({ server: httpServer, path: "/ws", maxPayload: MAX_FRAME_BYTES,
      verifyClient: ({ req }, done) => done(validOrigin(req), 403, "Browser origin is not allowed") });
    this.publisher = new ServerPublisher(chat, event => this.publish(event), logger);
    this.unsubscribe = chat.subscribe((sessionId, event) => this.publisher.publish(sessionId, event));
    this.unsubscribePlugins = pluginManagement?.subscribe(snapshot => this.publish({ version: 2, type: "event", serverInstanceId: this.publisher.serverInstanceId, event: "server.plugins", data: publicPluginSnapshot(snapshot) }));
    this.server.on("connection", socket => this.connect(socket));
  }
  /** Host plugins observe the same public incarnation IDs used by their calls. */
  onSessionEnded(listener: (sessionId: string) => void): () => void {
    return this.chat.onSessionEnded(raw => listener(this.publisher.wireId(raw)));
  }
  viewSessionId(raw: string): string | undefined {
    if (!this.chat.openSessionIds().includes(raw)) return undefined;
    const id = this.publisher.wireId(raw);
    try { this.publisher.rawId(id); return id; }
    catch { return undefined; }
  }
  /** Plugin input carries public incarnation IDs, never raw adapter IDs. */
  getSession(sessionId: string): { projectPath: string; sessionPath?: string; saved: boolean; status: "idle" | "running" | "blocked" } {
    return this.chat.getSession(this.publisher.rawId(sessionId));
  }
  getSessions(projectPaths: readonly string[]): ScopedSession[] {
    return this.chat.getSessions(projectPaths).map(session => ({ ...session, sessionId: this.publisher.wireId(session.sessionId) }));
  }
  withSessionScope<T>(projectPaths: readonly string[], operation: (scope: SessionScope) => Promise<T>): Promise<T> {
    return this.chat.withSessionScope(projectPaths, scope => operation({
      sessions: scope.sessions.map(session => ({ ...session, sessionId: this.publisher.wireId(session.sessionId) })),
      archiveAndClose: async (ids, action) => {
        const result = await scope.archiveAndClose(ids.map(id => this.publisher.rawId(id)), action);
        this.publisher.inventoryChanged();
        // Archiving hides saved history and a removal deletes a checkout, so the catalogue must rescan instead of reusing a cached scan.
        void this.publisher.refreshProjects().catch(() => undefined);
        return result;
      },
    }));
  }
  sessionKey(sessionId: string): string {
    return this.chat.captureSnapshot(this.publisher.rawId(sessionId)).sessionId;
  }
  readMessageImage(sessionId: string, messageId: string, index: number) {
    return this.chat.readMessageImage(this.publisher.rawId(sessionId), messageId, index);
  }
  /** Generic plugin transitions return public IDs; the publisher owns the mapping. */
  async createPluginSession(projectPath: string): Promise<string> {
    return this.publishPluginSession(await this.chat.newSession(projectPath));
  }
  private async publishPluginSession(raw: string): Promise<string> {
    const id = this.publisher.wireId(raw);
    await this.publisher.opened(raw);
    this.publisher.inventoryChanged();
    // SDKs accept snapshots only after inventory introduces the public id.
    await this.publisher.sendSnapshot(raw);
    return id;
  }
  async startPluginAgentSession(sourceId: string, projectPath: string, kickoff: string, signal: CancellationSignal): Promise<string> {
    const active = () => !signal.aborted && this.chat.openSessionIds().includes(sourceId);
    if (!active()) throw new Error("Plugin or source session is no longer active.");
    const raw = await this.chat.newSession(projectPath);
    const id = active() ? await this.publishPluginSession(raw) : undefined;
    if (!id || !active()) {
      await this.chat.closeTab(raw);
      this.publisher.inventoryChanged();
      throw new Error("Session start cancelled: plugin or source session is no longer active.");
    }
    // Do not wait for the new run to finish; it may ask its own questions.
    void this.chat.prompt(raw, kickoff).catch(error => {
      if (this.chat.openSessionIds().includes(sourceId)) this.publisher.publish(sourceId, {
        type: "notification", level: "error", message: `New session opened, but its kickoff failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }).finally(() => this.publisher.refreshAfterSessionWork(raw)).catch(() => undefined);
    return id;
  }
  async relocatePluginSession(sessionId: string, projectPath: string): Promise<string> {
    return this.publisher.wireId(await this.chat.relocateSession(this.publisher.rawId(sessionId), projectPath));
  }
  async archivePluginSession(sessionPath: string, archived: boolean): Promise<void> {
    await this.chat.archiveSession(sessionPath, archived);
    this.publisher.inventoryChanged();
  }
  async close(): Promise<void> {
    this.unsubscribe();
    this.unsubscribePlugins?.();
    this.publisher.dispose();
    for (const socket of this.server.clients) socket.terminate();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }
  private send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) throw new Error("Socket unavailable");
    const payload = JSON.stringify(message);
    if (Buffer.byteLength(payload) > MAX_FRAME_BYTES || socket.bufferedAmount + Buffer.byteLength(payload) > MAX_SEND_BYTES) {
      socket.close(1009, "Publication limit exceeded; reconnect to resynchronize"); throw new Error("Publication limit exceeded");
    }
    socket.send(payload, error => { if (error) socket.terminate(); });
  }
  private publish(event: Event): void {
    for (const [socket, client] of this.connections) {
      if (!client.connection.ready) continue;
      if (event.event === "presentation.changed" && !client.capabilities.includes("presentation")) continue;
      let publication = event;
      if (!client.capabilities.includes("presentation") && (event.event === "session.snapshot" || event.event === "session.replaced")) {
        const snapshot = event.event === "session.snapshot" ? event.data : event.data.snapshot;
        const { presentation: _presentation, ...core } = snapshot;
        publication = event.event === "session.snapshot" ? { ...event, data: core } : { ...event, data: { ...event.data, snapshot: core } };
      }
      try { this.send(socket, publication); } catch { socket.terminate(); }
    }
  }
  private connect(socket: WebSocket): void {
    const connectionId = randomUUID(); let selected: Capability[] = [];
    this.logger?.info("websocket.open", { connectionId });
    const capabilities: Capability[] = [...(this.pluginManagement ? ["pluginManagement" as const] : []), ...(this.pluginManagement?.rescan ? ["plugin.rescan" as const] : []), "presentation", "command.complete", "session.archive", "project.remove", ...(this.pluginRpc?.enabled ? ["plugin.call" as const] : []), ...(this.chat.appFeatures().length ? ["server.restart" as const] : [])];
    const connection = new V2Connection({
      serverInstanceId: this.publisher.serverInstanceId, connectionId, capabilities,
      isWritable: () => socket.readyState === WebSocket.OPEN,
      onInitialized: () => { this.connections.set(socket, { connection, capabilities: selected }); },
      send: message => this.send(socket, message), close: (code, reason) => socket.close(code, reason),
      prepareInitialize: async (_params, selectedCapabilities) => { selected = selectedCapabilities; return this.publisher.prepareInitial(connectionId, selected, () => publicPluginSnapshot(this.pluginManagement?.snapshot() ?? { revision: 0, plugins: [] })); },
      execute: async request => {
        const started = performance.now(); let ok = false;
        try { const execution = await this.executeFor(request, selected); ok = true; return execution; }
        finally { this.logSlowRequest(connectionId, request, performance.now() - started, ok); }
      },
      outcome: (request, operationId, outcome, error) => { if (request.sessionId) this.publisher.operation(request.sessionId, operationId, request.requestId, outcome, error); },
    });
    socket.on("message", (data, binary) => { if (binary) { socket.close(1003, "Text JSON frames required"); return; } connection.receive(data.toString()); });
    socket.on("error", error => this.logger?.error("websocket.error", { connectionId, message: error.message }));
    socket.on("close", (code, reason) => {
      const initialized = this.connections.delete(socket);
      this.logger?.info("websocket.close", { connectionId, code, reason: reason.toString("utf8").slice(0, 256), initialized, runtimeActive: this.chat.openSessionSnapshots().some(snapshot => snapshot.isStreaming) });
      connection.dispose();
    });
  }
  /** Names the operation and plugin method only; parameters may hold private content. */
  private logSlowRequest(connectionId: string, request: ExecutableRequest, durationMs: number, ok: boolean): void {
    if (durationMs < this.slowRequestMs) return;
    const plugin = request.method === "plugin.call" ? { contractId: request.params.contractId, pluginMethod: request.params.method } : {};
    this.logger?.warn("request.slow", { connectionId, requestId: request.requestId, method: request.method, ...plugin, ok, durationMs: Math.round(durationMs) });
  }
  private async executeFor(request: ExecutableRequest, selected: readonly Capability[]): Promise<V2Execution> {
    const execution = await executeOperation(request, this.chat, this.publisher, this.pluginRpc, this.resolveAttachments, this.pluginManagement);
    if (execution.kind === "completed" && !selected.includes("presentation") && (request.method === "session.snapshot" || request.method === "session.open" || request.method === "session.create")) {
      if (request.method === "session.snapshot") {
        const { presentation: _, ...core } = snapshotSchema.parse(execution.result); return { ...execution, result: core };
      }
      const result = operationSchemas["session.open"].result.parse(execution.result);
      const { presentation: _, ...snapshot } = result.snapshot; return { ...execution, result: { ...result, snapshot } };
    }
    return execution;
  }
}
