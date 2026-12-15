// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, test, vi } from "vitest";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { TerminalPanel } from "../TerminalPanel.js";
import { TerminalProvider, useTerminal } from "../../stores/TerminalProvider.js";
import type { TerminalRead } from "../../../contract.js";

// Keep the real emulator/parser; only omit jsdom's unsupported canvas/geometry.
vi.mock("@xterm/xterm", async importOriginal => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const actual = await importOriginal<typeof import("@xterm/xterm")>();
  return { ...actual, Terminal: class extends actual.Terminal {
    override open() {}
    override focus() {}
  } };
});
afterEach(cleanup);

test.each(["history", "mixed", "empty"])("reattachment suppresses historical replies and answers live queries (%s)", async mode => {
  const mixed = mode === "mixed";
  const state = { generation: "first", status: "running" as const, cols: 80, rows: 24, exitCode: null };
  const write = vi.fn(async () => ({ ok: true, value: state }));
  const historicalQuery = "\u001b[6n";
  const chunks = mode === "empty" ? [""] : ["old output", historicalQuery];
  const initialReads = chunks.length;
  const endCursor = chunks.join("").length;
  let cursor = 0;
  let resolveLive!: (value: { ok: true; value: TerminalRead }) => void;
  const live = new Promise<{ ok: true; value: TerminalRead }>(resolve => { resolveLive = resolve; });
  const read = vi.fn(async () => {
    const data = chunks.shift();
    if (data !== undefined) {
      const output = data + (mixed && !chunks.length ? historicalQuery : "");
      cursor += output.length;
      return { ok: true, value: { state, data: output, cursor, endCursor: Math.max(cursor, endCursor), historyGap: false } };
    }
    if (read.mock.calls.length === initialReads + 1) return live;
    return new Promise<never>(() => {});
  });
  const open = vi.fn(async () => ({ ok: true, value: state }));
  const remote = { open, resize: async () => ({ ok: true, value: state }), read, write };
  const host: PluginUIHost = { activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" }], connected: true,
    request: invoke => invoke({ plugin: () => remote } as never),
    createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
  let store!: ReturnType<typeof useTerminal>;
  function Probe() { store = useTerminal(); return <TerminalPanel/>; }
  const tree = (host: PluginUIHost) => <MantineProvider><TerminalProvider host={host}><Probe/></TerminalProvider></MantineProvider>;
  const view = render(tree(host));

  await waitFor(() => expect(read).toHaveBeenCalledTimes(initialReads + 1));
  expect(read.mock.calls[0]).toEqual([{ sessionId: "one", generation: "first", cursor: 0, wait: false }]);
  expect(read.mock.calls.at(-1)).toEqual([{ sessionId: "one", generation: "first", cursor: endCursor + (mixed ? historicalQuery.length : 0), wait: true }]);
  await act(async () => { await store.entries.get("one")!.output; });
  expect(write).toHaveBeenCalledTimes(mixed ? 1 : 0);
  expect(store.entries.get("one")!.ready).toBe(true);

  // Publishing unrelated host state must leave the pending live read attached.
  view.rerender(tree({ ...host, sessions: [{ sessionId: "one", status: "running" }] }));
  expect(open).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledTimes(initialReads + 1);
  expect(store.entries.get("one")!.ready).toBe(true);
  write.mockClear();

  await act(async () => { resolveLive({ ok: true, value: { state, data: historicalQuery, cursor: endCursor + historicalQuery.length, endCursor: endCursor + historicalQuery.length, historyGap: false } }); });
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(write).toHaveBeenCalledWith({ sessionId: "one", generation: "first", data: expect.stringMatching(/^\u001b\[\d+;\d+R$/) });
});
