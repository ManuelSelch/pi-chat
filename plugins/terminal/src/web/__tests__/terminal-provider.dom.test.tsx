// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { MAX_INPUT_BYTES, type TerminalState } from "../../contract.js";
import { guardTerminalKey, splitInput, TerminalProvider, useTerminal } from "../stores/TerminalProvider.js";

vi.mock("@xterm/xterm", () => ({ Terminal: class {
  options = { disableStdin: false };
  parser = { registerOscHandler: vi.fn() };
  loadAddon = vi.fn();
  dispose = vi.fn();
  reset = vi.fn();
  onResize = vi.fn();
  data?: (data: string) => void;
  onData(callback: (data: string) => void) { this.data = callback; }
} }));
vi.mock("@xterm/addon-fit", () => ({ FitAddon: class {} }));
afterEach(cleanup);
const running: TerminalState = { generation: "first", status: "running", cols: 80, rows: 24, exitCode: null };
function setup(write = vi.fn(async () => ({ ok: true, value: running }))) {
  const remote = { write: write as ReturnType<typeof vi.fn<(target: { sessionId: string; generation: string; data: string }) => Promise<unknown>>>, restart: vi.fn(async () => ({ ok: true, value: { ...running, generation: "second" } })) };
  let host: PluginUIHost = {
    activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" }, { sessionId: "two", status: "idle" }], connected: true,
    request: invoke => invoke({ plugin: () => remote } as never),
    createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
  const view = renderHook(useTerminal, { wrapper: ({ children }: { children: ReactNode }) => <TerminalProvider host={host}>{children}</TerminalProvider> });
  const entry = view.result.current.get("one");
  Object.assign(entry, { state: running, ready: true, attached: true });
  const input = (data: string) => (entry.terminal as unknown as { data(data: string): void }).data(data);
  return { view, entry, input, remote,
    navigate(sessionId: string | null) { host = { ...host, activeSessionId: sessionId }; view.rerender(); },
    closeSession() { host = { ...host, activeSessionId: null, sessions: host.sessions.filter(session => session.sessionId !== "one") }; view.rerender(); },
    disconnect() { host = { ...host, connected: false, sessions: [] }; view.rerender(); },
  };
}

test("retains one emulator per session across navigation and disposes on provider teardown", () => {
  const { view, entry, navigate } = setup();
  navigate("two");
  expect(view.result.current.get("two")).not.toBe(entry);
  navigate(null);
  navigate("one");
  expect(view.result.current.get("one")).toBe(entry);
  view.unmount();
  expect(entry.terminal.dispose).toHaveBeenCalledOnce();
});

test("releases an emulator only when its live session actually ends", () => {
  const { entry, closeSession } = setup();
  closeSession();
  expect(entry.terminal.dispose).toHaveBeenCalledOnce();
});

test("does not discard terminal state or transmit input during disconnection", async () => {
  const { entry, input, remote, disconnect } = setup();
  disconnect();
  input("must-not-send");
  await act(async () => { await entry.queue; });
  expect(remote.write).not.toHaveBeenCalled();
  expect(entry.terminal.dispose).not.toHaveBeenCalled();
});

test("stopped or busy terminals do not accept keystrokes", async () => {
  const { entry, input, remote } = setup();
  entry.state = { ...running, status: "stopped" };
  input("stopped");
  entry.state = running;
  entry.busy = true;
  input("busy");
  await act(async () => { await entry.queue; });
  expect(remote.write).not.toHaveBeenCalled();
});

test("rejects output-driven clipboard and hyperlink escape sequences", () => {
  const { entry } = setup();
  expect(entry.terminal.parser.registerOscHandler).toHaveBeenCalledWith(52, expect.any(Function));
  expect(entry.terminal.parser.registerOscHandler).toHaveBeenCalledWith(8, expect.any(Function));
});

test("does not apply an old confirmation to a different generation", async () => {
  const { view, entry, remote } = setup();
  await act(async () => { await view.result.current.action("one", "restart", "older"); });
  expect(remote.restart).not.toHaveBeenCalled();
  expect(entry.state?.generation).toBe("first");
});

test("drops queued input after a generation changes without retrying", async () => {
  const { entry, input, remote } = setup();
  input("dangerous command\r");
  entry.state = { ...running, generation: "second" };
  await act(async () => { await entry.queue; });
  expect(remote.write).not.toHaveBeenCalled();
});

test("does not retry uncertain input or replay following queued keys", async () => {
  const write = vi.fn(async () => { throw new Error("connection lost"); });
  const { entry, input } = setup(write);
  input("first");
  input("second");
  await act(async () => { await entry.queue; });
  expect(write).toHaveBeenCalledOnce();
  expect(entry.ready).toBe(false);
  expect(entry.error).toBe("connection lost");
});

test("serializes successful input and targets its original generation", async () => {
  const { entry, input, remote } = setup();
  input("one");
  input("two");
  await act(async () => { await entry.queue; });
  expect(remote.write.mock.calls.map(call => call[0])).toEqual([
    { sessionId: "one", generation: "first", data: "one" },
    { sessionId: "one", generation: "first", data: "two" },
  ]);
});

test("chunks pasted UTF-8 without splitting characters or exceeding input limits", () => {
  const data = "🙂".repeat(MAX_INPUT_BYTES);
  const chunks = splitInput(data);
  expect(chunks.join("")).toBe(data);
  expect(chunks.every(chunk => new TextEncoder().encode(chunk).length <= MAX_INPUT_BYTES)).toBe(true);
  expect(splitInput("")).toEqual([]);
});

test("captures terminal Escape and Ctrl+C without preventing their defaults", () => {
  for (const [key, ctrlKey] of [["Escape", false], ["c", true]] as const) {
    const event = new KeyboardEvent("keydown", { key, ctrlKey, cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    guardTerminalKey(event);
    expect(stop).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(false);
  }
  const event = new KeyboardEvent("keydown", { key: "a" });
  const stop = vi.spyOn(event, "stopPropagation");
  guardTerminalKey(event);
  expect(stop).not.toHaveBeenCalled();
});
