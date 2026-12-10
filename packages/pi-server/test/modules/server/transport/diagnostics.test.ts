import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiagnosticsDriver } from "../../../infra/diagnostics-driver.js";

describe("server performance diagnostics", () => {
  let server: DiagnosticsDriver;
  beforeEach(async () => { server = new DiagnosticsDriver(); await server.start(); });
  afterEach(async () => { await server.stop(); vi.restoreAllMocks(); });

  it("logs a slow request with its method and duration, never its parameters", async () => {
    await server.ping("fast");
    await server.completeSlowly("slow", "secret-prefix");

    await server.shouldLog("request.slow", {
      connectionId: expect.any(String), requestId: "slow", method: "command.complete", ok: true, durationMs: expect.any(Number),
    });
    expect(server.entries("request.slow")).toHaveLength(1);
    expect(server.entries("request.slow")[0]!.durationMs).toBeGreaterThanOrEqual(server.slowMs);
    server.shouldNotLogText("secret-prefix");
  });

  it("names the plugin contract and method of a slow plugin call", async () => {
    await server.callSlowPlugin("call");

    await server.shouldLog("request.slow", expect.objectContaining({
      requestId: "call", method: "plugin.call", contractId: "slow-demo", pluginMethod: "read", ok: true,
    }));
  });

  it("logs an event-loop stall with its duration", async () => {
    await server.blockEventLoop(150);

    await server.shouldLog("eventloop.stall", { durationMs: expect.any(Number) });
    expect(server.entries("eventloop.stall")[0]!.durationMs).toBeGreaterThanOrEqual(server.stallMs);
  });

  it("records browser request timeouts and main-thread stalls in the server log", async () => {
    const timeout = { kind: "requestTimeout", requestId: "sdk-7", method: "plugin.call", contractId: "worktrees", pluginMethod: "create", timeoutMs: 10_000, visibility: "visible" };
    const stall = { kind: "mainThreadStall", durationMs: 1_250, visibility: "hidden" };

    expect(await server.reportFromBrowser([timeout, stall])).toBe(204);

    await server.shouldLog("client.request_timeout", { requestId: "sdk-7", method: "plugin.call", contractId: "worktrees", pluginMethod: "create", timeoutMs: 10_000, visibility: "visible" });
    await server.shouldLog("client.main_thread_stall", { durationMs: 1_250, visibility: "hidden" });
  });

  it("rejects malformed, oversized or non-loopback diagnostics without logging", async () => {
    expect(await server.reportMalformedJson()).toBe(400);
    expect(await server.reportInvalidStall()).toBe(400);
    expect(await server.reportTooManyEvents()).toBe(400);
    expect(await server.reportOversizedBody()).toBe(413);
    expect(await server.reportFromForeignSite()).toBe(403);

    server.shouldNotLogWarnings();
  });
});
