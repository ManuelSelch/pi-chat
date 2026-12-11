import { afterEach, expect, test, vi } from "vitest";
import type { IPty } from "node-pty";
import type { TerminalState } from "../../contract.js";
import { TerminalHost } from "../terminal-host.js";

vi.mock("../process-tree.js", () => ({ sessionExecutable: "test-supervisor", ProcessTree: class {
  capture = async () => {};
  stop = async () => {};
} }));
afterEach(() => { vi.useRealTimers(); });

for (const action of ["session-ended", "stop", "restart", "dispose"] as const) {
  test(`${action} releases an idle host read without waiting for its timeout or socket closure`, async () => {
    vi.useFakeTimers();
    let endSession!: (sessionId: string) => void;
    const child = { pid: 123, onData: vi.fn(), onExit: vi.fn(), write: vi.fn(), resize: vi.fn() } as unknown as IPty;
    const host = new TerminalHost({
      getSession: async () => ({ projectPath: "/tmp" }),
      onSessionEnded: listener => { endSession = listener; return () => {}; },
    }, { spawn: () => child });
    try {
      const opened = await host.open("one");
      expect(opened.ok).toBe(true);
      const state = (opened as { ok: true; value: TerminalState }).value;
      let settled = false;
      const snapshot = await host.read("one", state.generation, 0, false);
      expect(snapshot).toMatchObject({ ok: true, value: { data: "", cursor: 0, endCursor: 0 } });
      expect(vi.getTimerCount()).toBe(0);
      const pending = host.read("one", state.generation, 0, true).then(result => { settled = true; return result; });
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(1);
      expect(settled).toBe(false);

      if (action === "session-ended") endSession("one");
      else if (action === "dispose") await host.dispose();
      else await host.control("one", state.generation, action);
      await vi.advanceTimersByTimeAsync(0);

      expect(settled).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      expect(await pending).toMatchObject(action === "session-ended" || action === "dispose"
        ? { ok: false, error: { code: "staleGeneration" } }
        : { ok: true, value: { state: { status: "stopped" } } });
    } finally { await host.dispose(); }
  });
}
