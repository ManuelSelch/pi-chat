import { useEffect, useRef } from "react";
import { TerminalView } from "./TerminalView.js";
import { TerminalToolbar } from "./TerminalToolbar.js";
import { TerminalConfirmation } from "./TerminalConfirmation.js";
import { guardTerminalKey, unwrap, useTerminal } from "../stores/TerminalProvider.js";
import { terminalContract, type TerminalRead } from "../../contract.js";
import { attachSize } from "../stores/attach-size.js";

export function TerminalPanel() {
  const store = useTerminal();
  const { host } = store;
  const sessionId = host.activeSessionId;
  const mount = useRef<HTMLDivElement>(null);
  const entry = sessionId ? store.get(sessionId) : undefined;
  const revision = entry?.revision;
  useEffect(() => {
    if (!entry || !mount.current) return;
    const container = mount.current;
    entry.element.style.height = "100%";
    entry.element.style.width = "100%";
    container.appendChild(entry.element);
    if (!entry.terminal.element) entry.terminal.open(entry.element);
    entry.attached = true;
    const fit = () => {
      if (!container.clientWidth || !container.clientHeight) return;
      const styles = getComputedStyle(container);
      entry.terminal.options.theme = {
        background: styles.backgroundColor,
        foreground: styles.color,
        cursor: styles.color,
      };
      const dimensions = entry.fit.proposeDimensions();
      if (dimensions) entry.terminal.resize(Math.max(2, Math.min(500, dimensions.cols)), Math.max(1, Math.min(300, dimensions.rows)));
    };
    fit();
    entry.terminal.focus();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    const themeObserver = new MutationObserver(fit);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mantine-color-scheme", "class", "style"] });
    // Capture owns these keys before panel shortcuts. Since capture stops the
    // event reaching xterm's textarea, forward its terminal input explicitly.
    const captureKey = (event: KeyboardEvent) => {
      guardTerminalKey(event);
      if (event.key === "Escape") entry.terminal.input("\u001b", true);
      if (event.ctrlKey && event.key.toLowerCase() === "c") {
        if (entry.terminal.hasSelection()) {
          void navigator.clipboard?.writeText(entry.terminal.getSelection()).catch(() => {
            entry.error = "Clipboard copy failed. Use the browser copy command.";
            store.notify();
          });
        } else entry.terminal.input("\u0003", true);
      }
    };
    const ownKeys = (event: KeyboardEvent) => event.stopPropagation();
    container.addEventListener("keydown", captureKey, true);
    container.addEventListener("keydown", ownKeys);
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      container.removeEventListener("keydown", captureKey, true);
      container.removeEventListener("keydown", ownKeys);
      entry.attached = false;
      entry.ready = false;
      entry.terminal.options.disableStdin = true;
      entry.epoch++;
      entry.element.remove();
    };
  }, [entry]);
  useEffect(() => {
    if (!sessionId || !entry || !host.connected || entry.busy) return;
    const epoch = ++entry.epoch;
    let cancelled = false;
    const current = () => !cancelled && epoch === entry.epoch;
    entry.ready = false;
    const run = async () => {
      try {
        const state = unwrap(await host.request(client => client.plugin(terminalContract).open({ sessionId })));
        if (!current()) return;
        await entry.output;
        if (!current()) return;
        if (entry.state?.generation !== state.generation) {
          entry.terminal.reset();
          entry.cursor = 0;
          entry.gap = false;
        }
        entry.state = state;
        entry.error = null;
        entry.terminal.options.disableStdin = true;
        store.notify();
        if (state.status === "running") {
          await attachSize(entry.terminal, async size => unwrap(await host.request(client => client.plugin(terminalContract).resize({ sessionId, generation: state.generation, ...size }))), current);
          if (!current()) return;
        }
        // Snapshot the initial backlog, including multiple bounded reads. Keep
        // parser-generated replies and user input disabled until it is rendered.
        let restoreUntil: number | undefined;
        let restored = false;
        // Drain retained history even when the shell has already exited.
        while (current()) {
          const generation: string = entry.state?.generation ?? state.generation;
          const result: TerminalRead = unwrap(await host.request(client => client.plugin(terminalContract).read({ sessionId, generation, cursor: entry.cursor, wait: restored })));
          if (!current()) return;
          if (result.state.generation !== generation) return;
          restoreUntil ??= result.endCursor;
          entry.state = result.state;
          entry.cursor = result.cursor;
          entry.gap ||= result.historyGap;
          const bytes = new TextEncoder().encode(result.data);
          const replayBytes = restored ? 0 : Math.max(0, Math.min(bytes.length, restoreUntil - (entry.cursor - bytes.length)));
          if (replayBytes) {
            entry.output = new Promise<void>(resolve => entry.terminal.write(bytes.subarray(0, replayBytes), resolve));
            await entry.output;
          }
          if (!current()) return;
          if (!restored && entry.cursor >= restoreUntil) {
            restored = true;
            entry.ready = true;
          }
          entry.terminal.options.disableStdin = !entry.ready || result.state.status !== "running";
          // New output can share the last replay chunk. Answer only its queries.
          if (bytes.length > replayBytes) {
            entry.output = new Promise<void>(resolve => entry.terminal.write(bytes.subarray(replayBytes), resolve));
            await entry.output;
          }
          if (!current()) return;
          store.notify();
          if (result.state.status === "stopped" && !result.data) break;
        }
      } catch (error) {
        if (!current()) return;
        entry.ready = false;
        entry.terminal.options.disableStdin = true;
        entry.error = (error as Error).message;
        store.notify();
      }
    };
    void run();
    return () => { cancelled = true; entry.ready = false; entry.terminal.options.disableStdin = true; entry.epoch++; };
    // Store callbacks intentionally read the retained per-session attachment.
  }, [sessionId, entry, host.connected, revision]);
  if (!sessionId || !entry) return null;
  return <TerminalView sessionId={sessionId} connected={host.connected} busy={entry.busy} ready={entry.ready}
    error={entry.error} gap={entry.gap} stopped={entry.state?.status === "stopped"} mount={mount}
    onRetry={() => { entry.revision++; store.notify(); }} onStart={() => void store.action(sessionId, "start")}/>;
}

export function TerminalHeader() {
  const store = useTerminal();
  const sessionId = store.host.activeSessionId;
  const entry = sessionId ? store.entries.get(sessionId) : undefined;
  const disabled = !store.host.connected || !entry?.state || entry.busy;
  const confirm = (action: "stop" | "restart") => {
    if (sessionId && entry?.state) store.setConfirmation({ sessionId, generation: entry.state.generation, action });
  };
  return <TerminalToolbar disabled={disabled || entry?.state?.status !== "running"} onRestart={() => confirm("restart")} onStop={() => confirm("stop")}/>;
}

export function TerminalOverlay() {
  const store = useTerminal();
  const confirmation = store.confirmation;
  const focus = store.host.useOverlayFocus(confirmation !== null);
  const close = () => store.setConfirmation(null);
  useEffect(() => {
    if (confirmation && confirmation.sessionId !== store.host.activeSessionId) store.setConfirmation(null);
  }, [confirmation, store.host.activeSessionId, store.setConfirmation]);
  return <TerminalConfirmation opened={confirmation !== null} action={confirmation?.action ?? "restart"} connected={store.host.connected}
    onClose={close} onExited={focus.onExitTransitionEnd} onConfirm={() => {
      if (!confirmation) return;
      close();
      void store.action(confirmation.sessionId, confirmation.action, confirmation.generation);
    }}/>;
}
