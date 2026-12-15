import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { MAX_INPUT_BYTES, terminalContract, type TerminalState, type TerminalResult } from "../../contract.js";

export interface Attachment {
  terminal: Terminal;
  fit: FitAddon;
  element: HTMLDivElement;
  state?: TerminalState;
  cursor: number;
  epoch: number;
  revision: number;
  error: string | null;
  gap: boolean;
  busy: boolean;
  attached: boolean;
  ready: boolean;
  queue: Promise<void>;
  output: Promise<void>;
}
export function unwrap<T>(result: TerminalResult<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
export function splitInput(data: string): string[] {
  const chunks: string[] = [];
  const encoder = new TextEncoder();
  let chunk = "";
  let bytes = 0;
  for (const character of data) {
    const size = encoder.encode(character).length;
    if (bytes + size > MAX_INPUT_BYTES) {
      chunks.push(chunk);
      chunk = "";
      bytes = 0;
    }
    chunk += character;
    bytes += size;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}
export function guardTerminalKey(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "stopPropagation">) {
  if (event.key === "Escape" || (event.ctrlKey && event.key.toLowerCase() === "c")) event.stopPropagation();
}

function useStore(host: PluginUIHost) {
  const hostRef = useRef(host);
  hostRef.current = host;
  const entries = useRef(new Map<string, Attachment>());
  const [, render] = useState(0);
  const [confirmation, setConfirmation] = useState<{ sessionId: string; generation: string; action: "stop" | "restart" } | null>(null);
  const notify = useCallback(() => render(value => value + 1), []);
  const get = (sessionId: string) => {
    let entry = entries.current.get(sessionId);
    if (entry) return entry;
    const terminal = new Terminal({ fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", cursorBlink: true, scrollback: 10000, allowProposedApi: false, disableStdin: true });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    // Refuse output-driven clipboard access and OSC hyperlinks. No link addons.
    terminal.parser.registerOscHandler(52, () => true);
    terminal.parser.registerOscHandler(8, () => true);
    entry = { terminal, fit, element: document.createElement("div"), cursor: 0, epoch: 0, revision: 0, error: null, gap: false, busy: false, attached: false, ready: false, queue: Promise.resolve(), output: Promise.resolve() };
    entries.current.set(sessionId, entry);
    const target = entry;
    terminal.onData(data => { for (const chunk of splitInput(data)) send(sessionId, target, "write", chunk); });
    terminal.onResize(({ cols, rows }) => send(sessionId, target, "resize", { cols, rows }));
    return entry;
  };
  const send = (sessionId: string, entry: Attachment, method: "write" | "resize", payload: string | { cols: number; rows: number }) => {
    const generation = entry.state?.generation;
    const epoch = entry.epoch;
    if (!generation || !entry.ready || entry.busy || !entry.attached || !hostRef.current.connected || entry.state?.status !== "running") return;
    entry.queue = entry.queue.then(async () => {
      if (epoch !== entry.epoch || generation !== entry.state?.generation || !entry.ready || !entry.attached || !hostRef.current.connected) return;
      try {
        const state = unwrap(await hostRef.current.request(client => {
          const remote = client.plugin(terminalContract);
          const target = { sessionId, generation };
          return method === "write" ? remote.write({ ...target, data: payload as string }) : remote.resize({ ...target, ...(payload as { cols: number; rows: number }) });
        }));
        if (epoch !== entry.epoch || generation !== entry.state?.generation) return;
        entry.state = state;
      } catch (error) {
        if (epoch !== entry.epoch) return;
        entry.error = (error as Error).message;
        // Never retry uncertain input or allow already queued keystrokes to replay.
        entry.ready = false;
        entry.terminal.options.disableStdin = true;
        entry.epoch++;
      }
      notify();
    });
  };
  const action = async (sessionId: string, method: "start" | "stop" | "restart", expectedGeneration?: string) => {
    const entry = entries.current.get(sessionId);
    const generation = entry?.state?.generation;
    if (!entry || !generation || entry.busy || !hostRef.current.connected || (expectedGeneration && expectedGeneration !== generation)) return;
    entry.busy = true;
    entry.ready = false;
    entry.terminal.options.disableStdin = true;
    const epoch = ++entry.epoch;
    notify();
    await entry.queue;
    try {
      const state = unwrap(await hostRef.current.request(client => client.plugin(terminalContract)[method]({ sessionId, generation })));
      if (entry.epoch !== epoch) return;
      await entry.output;
      if (entry.epoch !== epoch) return;
      if (state.generation !== entry.state?.generation) {
        entry.terminal.reset();
        entry.cursor = 0;
        entry.gap = false;
      }
      entry.state = state;
      entry.error = null;
    } catch (error) {
      if (entry.epoch === epoch) entry.error = (error as Error).message;
    } finally {
      entry.busy = false;
      entry.revision++;
      notify();
    }
  };
  useEffect(() => {
    if (!host.connected) return;
    const live = new Set(host.sessions.map(session => session.sessionId));
    for (const [id, entry] of entries.current) {
      if (live.has(id) || id === host.activeSessionId) continue;
      entry.epoch++;
      entry.ready = false;
      entry.attached = false;
      entry.terminal.dispose();
      entries.current.delete(id);
    }
  }, [host.connected, host.sessions, host.activeSessionId]);
  useEffect(() => {
    const retained = entries.current;
    return () => { for (const entry of retained.values()) { entry.epoch++; entry.attached = false; entry.terminal.dispose(); } retained.clear(); };
  }, []);
  return { host, entries: entries.current, get, notify, action, confirmation, setConfirmation };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function TerminalProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  return <Context.Provider value={useStore(host)}>{children}</Context.Provider>;
}
export function useTerminal() {
  const store = useContext(Context);
  if (!store) throw new Error("Missing terminal provider");
  return store;
}
export function useTerminalOverlayOpen() { return useTerminal().confirmation !== null; }
