import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDiagnosticsReporter, diagnosticsUrl } from "../diagnostics-reporter.js";

beforeEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers());
const stall = (durationMs: number) => ({ kind: "mainThreadStall" as const, durationMs, visibility: "visible" as const });

it("derives the diagnostics URL from the WebSocket endpoint", () => {
  expect(diagnosticsUrl("ws://127.0.0.1:8788/ws?token=x")).toBe("http://127.0.0.1:8788/diagnostics");
  expect(diagnosticsUrl("wss://chat.example/ws")).toBe("https://chat.example/diagnostics");
});

it("batches events into one report and caps each batch", () => {
  const send = vi.fn(); const reporter = createDiagnosticsReporter("ws://host:1/ws", send);
  for (let i = 0; i < 60; i++) reporter.record(stall(1_000 + i));
  expect(send).not.toHaveBeenCalled();

  vi.advanceTimersByTime(5_000);

  expect(send).toHaveBeenCalledOnce();
  const [url, body] = send.mock.calls[0]!; expect(url).toBe("http://host:1/diagnostics");
  expect(JSON.parse(body).events).toHaveLength(50); expect(JSON.parse(body).events[0]).toEqual(stall(1_000));
  reporter.dispose(); expect(vi.getTimerCount()).toBe(0);
});

it("never throws when reporting fails", () => {
  const reporter = createDiagnosticsReporter("ws://host:1/ws", () => { throw new Error("offline"); });
  reporter.record(stall(1_000));
  expect(() => vi.advanceTimersByTime(5_000)).not.toThrow();
  reporter.dispose();
});
