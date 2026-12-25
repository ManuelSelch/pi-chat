import assert from "node:assert/strict";
import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { createPiServer, type PiServer } from "@manuelselch/pi-server";
import { folderOpeningPlugin, folderOpeningContract } from "@manuelselch/pi-plugin-folder-opening/host";
import { BrowserClient } from "./browser-client.js";
import { BrowserDriver } from "./browser-driver.js";
import { ChatDriver } from "./chat-driver.js";
import { ExtensionDriver } from "./extension-driver.js";
import { ProjectDriver } from "./project-driver.js";
import { TabDriver } from "./tab-driver.js";
import { TestWorld, type AssistantResponse } from "./test-world.js";
import type { DriverContext } from "./driver-context.js";

async function cleanup(client: BrowserClient | undefined, server: PiServer | undefined, world: TestWorld): Promise<void> {
  try { await client?.close(); }
  finally {
    try {
      await server?.close();
    } finally { await world.dispose(); }
  }
}

export interface PiChatDriverOptions {
  responses?: readonly AssistantResponse[];
  timeoutMs?: number;
  /** Start without a conversation; Tabs.Create supplies its own responses. */
  startAtHome?: boolean;
  /** Explicit inline Pi extensions, loaded independently in each test session. */
  extensions?: readonly ExtensionFactory[];
}

/** Owns isolated real Pi sessions, a server, and a browser-facing client. */
export class PiChatDriver {
  readonly browser: BrowserDriver;
  readonly chat: ChatDriver;
  readonly tabs: TabDriver;
  readonly projects: ProjectDriver;
  readonly extensions: ExtensionDriver;
  private disposal?: Promise<void>;
  private static readonly otherClients = new WeakMap<DriverContext, BrowserClient>();

  private constructor(
    private readonly context: DriverContext,
    private readonly server: PiServer,
    private readonly world: TestWorld,
  ) {
    this.browser = new BrowserDriver(context);
    this.chat = new ChatDriver(context);
    this.tabs = new TabDriver(context);
    this.projects = new ProjectDriver(context);
    this.extensions = new ExtensionDriver(context);
  }

  static async start(options: PiChatDriverOptions = {}): Promise<PiChatDriver> {
    const timeoutMs = options.timeoutMs ?? 5000;
    assert(Number.isFinite(timeoutMs) && timeoutMs > 0, "timeoutMs must be positive and finite");
    assert(!options.startAtHome || !options.responses?.length, "Supply home-start response scripts to Tabs.Create, not PiChatDriver.start");
    const world = new TestWorld(options.extensions);
    let server: PiServer | undefined;
    let client: BrowserClient | undefined;
    try {
      const initial = options.startAtHome ? undefined : await world.create(options.responses ?? []);
      server = await createPiServer({ runtime: initial, runtimeFactory: world.factory, plugins: [folderOpeningPlugin], pluginRpcContracts: [folderOpeningContract] });
      const listeningServer = server;
      await new Promise<void>((resolve, reject) => {
        listeningServer.httpServer.once("error", reject);
        listeningServer.httpServer.listen(0, "127.0.0.1", () => {
          listeningServer.httpServer.off("error", reject);
          resolve();
        });
      });
      client = new BrowserClient(server, timeoutMs);
      const context: DriverContext = {
        client,
        projectPath: world.projectPath,
        reserveSession: responses => world.reserveSession(responses),
        remainingResponses: () => world.remainingResponses(context.client.chat.sessionPath ?? context.client.appState.activeSessionId),
        nextPrompt: () => world.nextPrompt(context.client.chat.sessionPath ?? context.client.appState.activeSessionId),
        releaseControlledResponse: () => world.releaseControlledResponse(context.client.chat.sessionPath ?? context.client.appState.activeSessionId),
        async reconnect() {
          const active = context.client.appState.activeSessionId;
          await context.client.close();
          // Fresh state requires authoritative snapshots instead of keeping a
          // cached transcript that could hide a broken reconnect.
          context.client = new BrowserClient(listeningServer, timeoutMs, active);
          await context.client.ready("Browser.Reconnect");
        },
        async openSecondBrowser() {
          assert(!PiChatDriver.otherClients.has(context), "Second browser already open");
          const previous = context.client;
          const next = new BrowserClient(listeningServer, timeoutMs, previous.appState.activeSessionId);
          try {
            await next.ready("Browser.OpenSecondBrowser");
            assert.equal(previous.sdk.getState().connection.phase, "ready", "Original browser disconnected");
          } catch (error) { await next.close(); throw error; }
          PiChatDriver.otherClients.set(context, previous);
          context.client = next;
        },
        switchBrowser() {
          const other = PiChatDriver.otherClients.get(context);
          assert(other, "Second browser is not open");
          PiChatDriver.otherClients.set(context, context.client);
          context.client = other;
        },
      };
      const app = new PiChatDriver(context, server, world);
      await client.ready("PiChatDriver.start");
      if (!options.startAtHome && client.appState.tabs[0]) client.focus(client.appState.tabs[0].sessionId);
      return app;
    } catch (error) {
      try { await cleanup(client, server, world); }
      catch (cleanupError) {
        throw new AggregateError([error, cleanupError], "PiChatDriver.start failed, then cleanup failed", { cause: error });
      }
      throw error;
    }
  }

  dispose(): Promise<void> {
    this.disposal ??= (async () => {
      try { await PiChatDriver.otherClients.get(this.context)?.close(); }
      finally { await cleanup(this.context.client, this.server, this.world); }
    })();
    return this.disposal;
  }
}
