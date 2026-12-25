import express from "express";
import type { ImageContent } from "@manuelselch/pi-sdk/protocol";
import type { Plugin, RemoteContract } from "@manuelselch/pi-sdk/plugins";
import { PluginRpc } from "./transport/plugin-rpc.js";
import { createPluginRuntime } from "./plugins/runtime.js";
import { createCatalogRuntime, PluginDiscoveryError, type DiscoverHostPlugins, type HostPluginCatalogEntry, type HostPluginConfiguration, type HostPluginSettings } from "./plugins/catalog.js";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";
import type { AgentSessionRuntime, ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { ChatApplicationService } from "./application/chat-application-service.js";
import { PiRuntimeAdapter } from "./runtime/pi/pi-runtime-adapter.js";
import { pluginSessionExtension } from "./plugins/session-tools.js";
import { ProjectSessionService } from "./projects/project-session-service.js";
import { ProjectMetadataStore } from "./projects/project-metadata-store.js";
import type { ProjectSessionLister } from "./projects/catalogue-types.js";
import type { WorktreeRepository } from "./projects/worktree-discovery.js";
import { WebSocketTransport } from "./transport/websocket-transport.js";
import { validatedBrowserOrigins } from "./transport/browser-origin.js";
import type { AttachmentResolver, RuntimeAdapter, RuntimeAdapterFactory } from "./runtime/contracts.js";
import type { FileLogger } from "./logging/file-logger.js";
import { clientDiagnosticsRoute, monitorEventLoop } from "./logging/diagnostics.js";
import type { RestartService } from "./bootstrap/restart-service.js";

export type { AttachmentResolver, RuntimeAdapter, RuntimeAdapterFactory, RuntimeSnapshot, RuntimeEvent } from "./runtime/contracts.js";
export { createRestartService } from "./bootstrap/restart-service.js";
export type { RestartService, RestartPlan, RestartOptions } from "./bootstrap/restart-service.js";
export { createFileLogger } from "./logging/file-logger.js";
export type { FileLogger, FileLoggerOptions } from "./logging/file-logger.js";
export type { ProjectSessionLister, PersistedSessionRecord } from "./projects/catalogue-types.js";
export type { WorktreeRepository, DiscoveredWorktree } from "./projects/worktree-discovery.js";

export interface CatalogueOptions {
  lister?: ProjectSessionLister;
  sessionsDirectory?: string;
  discovery?: { forDirectory(directory: string): Promise<WorktreeRepository | undefined> };
  metadataFile?: string;
  /** null suppresses the permanent home-folder catalogue entry in isolated hosts. */
  homeDirectory?: string | null;
}
export type { ScopedSession, SessionScope, SessionScopeOptions } from "./application/session-scope.js";
import type { ScopedSession, SessionScope, SessionScopeOptions } from "./application/session-scope.js";

export interface ServerPluginServices {
  /** Runtime closure/replacement, not browser navigation or disconnect. */
  onSessionEnded(listener: (sessionId: string) => void): () => void;
  getSessions(projectPaths: readonly string[], options?: SessionScopeOptions): Promise<ScopedSession[]>;
  withSessionScope<T>(projectPaths: readonly string[], operation: (scope: SessionScope) => Promise<T>, options?: SessionScopeOptions): Promise<T>;
  /** Available to handlers after server readiness, not during plugin setup. */
  getSession(sessionId: string): Promise<{ projectPath: string; sessionPath?: string; saved: boolean; status: "idle" | "running" | "blocked" }>;
  sessionKey(sessionId: string): Promise<string>;
  readMessageImage(sessionId: string, messageId: string, index: number): Promise<ImageContent>;
  /** Creates a fresh session in a project checkout and returns its public id. */
  createSession(projectPath: string): Promise<string>;
  /** Continues a session's conversation in another checkout, returning its public id. */
  relocateSession(sessionId: string, projectPath: string): Promise<string>;
  /** Archives or restores a saved conversation by its server-local path. */
  archiveSession(sessionPath: string, archived: boolean): Promise<void>;
}
export { PluginDiscoveryError } from "./plugins/catalog.js";
export type { DiscoverHostPlugins, HostPluginCatalogEntry, HostPluginModule, HostPluginSettings, HostPluginConfiguration } from "./plugins/catalog.js";
export type { PluginSessionTools } from "./plugins/session-tools.js";

export interface PiServerOptions {
  /** Trusted bundled catalog; discovery remains the embedding application's responsibility. */
  pluginCatalog?: readonly HostPluginCatalogEntry[];
  discoverPlugins?: DiscoverHostPlugins;
  pluginPreferencesFile?: string;
  /** Private startup inputs; each catalog factory sees only its own values. */
  pluginSettings?: HostPluginConfiguration;
  /** Explicit built-in host plugins, activated once per server before readiness. */
  plugins?: readonly Plugin[] | ((services: ServerPluginServices) => readonly Plugin[]);
  /** Contracts explicitly exposed over the existing WebSocket; none by default. */
  pluginRpcContracts?: readonly RemoteContract[];
  resolveAttachments?: AttachmentResolver;
  runtime?: RuntimeAdapter;
  /** Custom runtimes may load managed tools alongside their own resources. */
  runtimeFactory?: RuntimeAdapterFactory | ((managedTools: ExtensionFactory | undefined) => RuntimeAdapterFactory);
  staticDirectory?: string;
  /** Opt-in exact browser workspace origins in addition to the request host. Not authentication. */
  allowedBrowserOrigins?: readonly string[];
  restart?: RestartService;
  logger?: FileLogger;
  catalogue?: CatalogueOptions;
  /** Thresholds for slow-request and event-loop-stall log entries. */
  diagnostics?: { slowRequestMs?: number; eventLoopStallMs?: number };
}
export interface PiServer {
  httpServer: Server;
  /** Trusted embedding hook, not exposed to HTTP or WebSocket clients. */
  reloadPluginSettings?(id: string, values: HostPluginSettings | undefined, rebuild?: boolean): Promise<void>;
  close(): Promise<void>;
}
export function createPiRuntimeAdapter(runtime: AgentSessionRuntime): RuntimeAdapter {
  return PiRuntimeAdapter.fromRuntime(runtime);
}
interface ServerResources {
  transport?: WebSocketTransport;
  application?: ChatApplicationService;
  endedListeners: Set<(sessionId: string) => void>;
}

function createPluginServices(resources: ServerResources): ServerPluginServices {
  return {
    onSessionEnded: listener => {
      resources.endedListeners.add(listener);
      return () => { resources.endedListeners.delete(listener); };
    },
    getSessions: async (projectPaths, options) => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.getSessions(projectPaths, options);
    },
    withSessionScope: async (projectPaths, operation, options) => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.withSessionScope(projectPaths, operation, options);
    },
    sessionKey: async sessionId => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.sessionKey(sessionId);
    },
    readMessageImage: async (sessionId, messageId, index) => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.readMessageImage(sessionId, messageId, index);
    },
    getSession: async sessionId => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.getSession(sessionId);
    },
    createSession: async projectPath => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.createPluginSession(projectPath);
    },
    relocateSession: async (sessionId, projectPath) => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.relocatePluginSession(sessionId, projectPath);
    },
    archiveSession: async (sessionPath, archived) => {
      if (!resources.transport) throw new Error("Server application is not ready.");
      return resources.transport.archivePluginSession(sessionPath, archived);
    },
  };
}

function createHttpServer(staticDirectory: string | undefined, logger: FileLogger | undefined): Server {
  const app = express();
  app.get("/health", (_request, response) => response.json({ ok: true }));
  app.post("/diagnostics", ...clientDiagnosticsRoute(logger));
  if (staticDirectory) {
    const directory = resolve(staticDirectory);
    app.use(express.static(directory));
    app.get("/{*path}", (_request, response) => response.sendFile("index.html", { root: directory }));
  }
  return createServer(app);
}

async function cleanupResources(teardown: (() => void | Promise<void>)[]): Promise<void> {
  const errors: unknown[] = [];
  for (const release of teardown) {
    try { await release(); }
    catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, "Server cleanup failed.");
}

export async function createPiServer(options: PiServerOptions = {}): Promise<PiServer> {
  const allowedOrigins = validatedBrowserOrigins(options.allowedBrowserOrigins ?? []);
  const resources: ServerResources = { endedListeners: new Set() };
  const services = createPluginServices(resources);
  if ((options.pluginCatalog || options.discoverPlugins) && options.plugins) throw new Error("Choose pluginCatalog or explicit plugins, not both.");
  const bundled = options.pluginCatalog ?? [];
  const local = await options.discoverPlugins?.().then(entries => {
    const ids = new Set(bundled.map(entry => entry.id));
    for (const entry of entries) {
      if (ids.has(entry.id)) throw new PluginDiscoveryError(`Duplicate plugin ID: ${entry.id}.`);
      ids.add(entry.id);
    }
    return entries;
  }).catch(error => {
    options.logger?.warn("plugin.discoveryFailed", { message: error instanceof Error ? error.message : "Plugin discovery failed." });
    return [];
  }) ?? [];
  const catalog = options.pluginCatalog || options.discoverPlugins
    ? await createCatalogRuntime([...bundled, ...local], services, options.pluginPreferencesFile, options.discoverPlugins, options.pluginSettings)
    : undefined;
  const definitions = typeof options.plugins === "function" ? options.plugins(services) : options.plugins ?? [];
  const plugins = catalog?.runtime ?? createPluginRuntime(definitions);
  await plugins.start();

  const teardown: (() => void | Promise<void>)[] = [() => plugins.dispose()];

  try {
    const pluginRpc = new PluginRpc(plugins, catalog?.rpcContracts ?? options.pluginRpcContracts ?? []);
    const catalogue = options.catalogue ?? {};
    const projects = new ProjectSessionService(catalogue.lister, catalogue.sessionsDirectory, catalogue.discovery,
      catalogue.metadataFile ? new ProjectMetadataStore(catalogue.metadataFile) : undefined,
      catalogue.homeDirectory);
    const sessionExtension = catalog && pluginSessionExtension(catalog.sessionTools, signal => ({
      signal,
      viewSessionId: id => resources.transport?.viewSessionId(id),
      relocateWhenIdle: (id, resolvePath) => {
        if (!resources.application) throw new Error("Server application is not ready.");
        resources.application.queueSessionRelocation(id, resolvePath, signal);
      },
      startSession: (id, path, kickoff) => {
        if (!resources.transport) throw new Error("Server application is not ready.");
        return resources.transport.startPluginAgentSession(id, path, kickoff, signal);
      },
    }), (pluginId, error) => options.logger?.warn("plugin.session_tools_failed", { pluginId, message: error instanceof Error ? error.message : "Tool registration failed." }));
    const customFactory = typeof options.runtimeFactory === "function" ? options.runtimeFactory(sessionExtension) : options.runtimeFactory;
    const factory = customFactory ?? {
      continueProject: (path: string) => PiRuntimeAdapter.create(path, sessionExtension),
      openSession: (path: string) => PiRuntimeAdapter.openSession(path, sessionExtension),
      newSession: (path: string) => PiRuntimeAdapter.newSession(path, sessionExtension),
    };
    const httpServer = createHttpServer(options.staticDirectory, options.logger);
    teardown.unshift(async () => {
      if (httpServer.listening) await new Promise<void>((done, reject) => httpServer.close(error => error ? reject(error) : done()));
    });
    const chat = new ChatApplicationService(options.runtime, factory, projects, options.restart);
    resources.application = chat;
    teardown.push(() => { resources.application = undefined; return chat.dispose(); });
    const connection = new WebSocketTransport(httpServer, chat, options.logger, pluginRpc, catalog?.resolveAttachments ?? options.resolveAttachments, catalog?.management, options.diagnostics?.slowRequestMs, allowedOrigins);
    if (options.logger) teardown.push(monitorEventLoop(options.logger, options.diagnostics?.eventLoopStallMs));
    resources.transport = connection;
    teardown.push(connection.onSessionEnded(sessionId => {
      for (const listener of resources.endedListeners) listener(sessionId);
    }));
    teardown.unshift(() => { resources.transport = undefined; return connection.close(); });
    let closing: Promise<void> | undefined;
    return { httpServer, ...(catalog && { reloadPluginSettings: catalog.reloadPluginSettings }), close() {
      return closing ??= (async () => {
        options.logger?.info("server.shutdown");
        await cleanupResources(teardown);
      })();
    } };
  } catch (error) {
    try { await cleanupResources(teardown); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], "Server startup and cleanup failed."); }
    throw error;
  }
}
