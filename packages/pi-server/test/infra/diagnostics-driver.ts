import type { AddressInfo } from "node:net";
import { expect, vi } from "vitest";
import { definePlugin, defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { z } from "zod";
import { createPiServer, type PiServer } from "../../src/index.js";
import { FakeRuntimeAdapter } from "./fake-runtime-adapter.js";
import { v2Socket } from "./v2-socket.js";

const slowContract = defineRemoteContract({ id: "slow-demo", version: 1, methods: { read: { input: z.null(), output: z.number() } } });
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const stall = (durationMs: number) => ({ kind: "mainThreadStall", durationMs, visibility: "visible" });

/** Real server over HTTP/WebSocket with a recording logger and short diagnostic thresholds. */
export class DiagnosticsDriver {
  readonly slowMs = 30;
  readonly stallMs = 50;
  private readonly logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), flush: vi.fn(async () => {}), close: vi.fn(async () => {}) };
  private readonly runtime = new FakeRuntimeAdapter();
  private server?: PiServer;
  private socket?: Awaited<ReturnType<typeof v2Socket>>;
  private sessionId = "";

  async start(): Promise<void> {
    const slowRead = async () => { await delay(this.slowMs * 2); return 1; };
    const plugin = definePlugin({ id: slowContract.id, provides: [slowContract],
      host: async () => ({ setup(ctx) { ctx.provide(slowContract, { read: slowRead }); } }) });
    this.server = await createPiServer({ runtime: this.runtime, logger: this.logger, plugins: [plugin], pluginRpcContracts: [slowContract],
      diagnostics: { slowRequestMs: this.slowMs, eventLoopStallMs: this.stallMs } });
    await new Promise<void>(resolve => this.server!.httpServer.listen(0, "127.0.0.1", resolve));
    this.socket = await v2Socket(this.server);
    this.sessionId = (await this.socket.initialize()).snapshots[0]!.sessionId;
  }

  async stop(): Promise<void> { await this.server?.close(); }

  // Requests
  async ping(requestId: string): Promise<void> { await this.request("server.ping", requestId); }

  async completeSlowly(requestId: string, argumentPrefix: string): Promise<void> {
    vi.spyOn(this.runtime, "completeCommandArguments").mockImplementation(async () => { await delay(this.slowMs * 2); return []; });
    await this.request("command.complete", requestId, { commandName: "deploy", argumentPrefix }, this.sessionId);
  }

  async callSlowPlugin(requestId: string): Promise<void> {
    await this.request("plugin.call", requestId, { contractId: slowContract.id, contractVersion: 1, method: "read", input: null });
  }

  async blockEventLoop(ms: number): Promise<void> {
    await delay(this.stallMs);
    const until = Date.now() + ms; while (Date.now() < until) { /* Busy-wait. */ }
  }

  // Browser reports
  reportFromBrowser(events: unknown[], origin = "http://localhost:5191"): Promise<number> {
    return this.post(JSON.stringify({ events }), origin);
  }
  reportMalformedJson(): Promise<number> { return this.post("not json"); }
  reportInvalidStall(): Promise<number> { return this.reportFromBrowser([{ ...stall(1_000), durationMs: "long" }]); }
  reportTooManyEvents(): Promise<number> { return this.reportFromBrowser(Array.from({ length: 51 }, () => stall(1_000))); }
  reportOversizedBody(): Promise<number> { return this.post("x".repeat(70_000)); }
  reportFromForeignSite(): Promise<number> { return this.reportFromBrowser([stall(1_000)], "https://example.com"); }

  // Log assertions
  async shouldLog(event: string, fields: Record<string, unknown>): Promise<void> {
    await vi.waitFor(() => expect(this.logger.warn).toHaveBeenCalledWith(event, fields));
  }
  entries(event: string): Record<string, unknown>[] {
    return this.logger.warn.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields as Record<string, unknown>);
  }
  shouldNotLogText(text: string): void { expect(JSON.stringify(this.logger.warn.mock.calls)).not.toContain(text); }
  shouldNotLogWarnings(): void { expect(this.logger.warn).not.toHaveBeenCalled(); }

  private async request(method: string, requestId: string, params: object = {}, sessionId?: string): Promise<void> {
    this.socket!.send(method, requestId, params, sessionId);
    await this.socket!.response(requestId);
  }

  private async post(body: string, origin?: string): Promise<number> {
    const { port } = this.server!.httpServer.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/diagnostics`, {
      method: "POST", body, headers: { "content-type": "text/plain", ...(origin ? { origin } : {}) },
    });
    return response.status;
  }
}
