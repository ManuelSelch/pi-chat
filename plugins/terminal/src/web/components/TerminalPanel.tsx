import { useEffect, useRef } from "react";
import { ActionIcon, Alert, Button, Group, Modal, Text } from "@mantine/core";
import { IconPlayerStop, IconReload } from "@tabler/icons-react";
import { guardTerminalKey, unwrap, useTerminal } from "../stores/TerminalProvider.js";
import { terminalContract, type TerminalRead } from "../../contract.js";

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
    container.addEventListener("keydown", captureKey, true);
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      container.removeEventListener("keydown", captureKey, true);
      entry.attached = false;
      entry.ready = false;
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
        entry.terminal.options.disableStdin = state.status !== "running";
        store.notify();
        if (state.status === "running") {
          const { cols, rows } = entry.terminal;
          unwrap(await host.request(client => client.plugin(terminalContract).resize({ sessionId, generation: state.generation, cols, rows })));
          if (!current()) return;
        }
        entry.ready = true;
        // Drain retained history even when the shell has already exited.
        while (current()) {
          const generation: string = entry.state?.generation ?? state.generation;
          const result: TerminalRead = unwrap(await host.request(client => client.plugin(terminalContract).read({ sessionId, generation, cursor: entry.cursor })));
          if (!current()) return;
          if (result.state.generation !== generation) return;
          entry.state = result.state;
          entry.cursor = result.cursor;
          entry.gap ||= result.historyGap;
          if (result.data) {
            entry.output = new Promise<void>(resolve => entry.terminal.write(result.data, resolve));
            await entry.output;
          }
          if (!current()) return;
          entry.terminal.options.disableStdin = result.state.status !== "running";
          store.notify();
          if (result.state.status === "stopped" && !result.data) break;
        }
      } catch (error) {
        if (!current()) return;
        entry.ready = false;
        entry.error = (error as Error).message;
        store.notify();
      }
    };
    void run();
    return () => { cancelled = true; entry.ready = false; entry.epoch++; };
    // Store callbacks intentionally read the retained per-session attachment.
  }, [sessionId, entry, host.connected, revision]);
  if (!sessionId || !entry) return null;
  return <section aria-label="Terminal" className="flex h-full min-h-0 flex-col">
    {!host.connected && <div role="status" className="px-3 py-1 text-sm text-(--mantine-color-dimmed)">Disconnected. Reconnecting will reattach this terminal.</div>}
    {entry.error && <Alert color="red" title="Terminal unavailable"><Text size="sm">{entry.error}</Text><Button size="compact-xs" variant="subtle" disabled={!host.connected || entry.busy} onClick={() => { entry.revision++; store.notify(); }}>Retry connection</Button></Alert>}
    {entry.gap && <div role="status" className="px-3 py-1 text-sm text-(--mantine-color-dimmed)">Earlier terminal output was truncated.</div>}
    <div ref={mount} data-testid="terminal-emulator" data-terminal-keyboard className="min-h-0 flex-1 bg-(--mantine-color-body) p-2 text-(--mantine-color-text)" />
    {entry.state?.status === "stopped" && <div className="flex items-center gap-3 p-3"><Text size="sm" c="dimmed">Terminal stopped</Text><Button size="xs" variant="light" color="gray" disabled={!host.connected || entry.busy} onClick={() => void store.action(sessionId, "start")}>Start terminal</Button></div>}
  </section>;
}

export function TerminalHeader() {
  const store = useTerminal();
  const sessionId = store.host.activeSessionId;
  const entry = sessionId ? store.entries.get(sessionId) : undefined;
  const disabled = !store.host.connected || !entry?.state || entry.busy;
  const confirm = (action: "stop" | "restart") => {
    if (sessionId && entry?.state) store.setConfirmation({ sessionId, generation: entry.state.generation, action });
  };
  return <Group gap={2}>
    <ActionIcon size={28} variant="subtle" color="gray" aria-label="Restart terminal" disabled={disabled || entry?.state?.status !== "running"} onClick={() => confirm("restart")}><IconReload size={15} /></ActionIcon>
    <ActionIcon size={28} variant="subtle" color="gray" aria-label="Stop terminal" disabled={disabled || entry?.state?.status !== "running"} onClick={() => confirm("stop")}><IconPlayerStop size={15} /></ActionIcon>
  </Group>;
}

export function TerminalOverlay() {
  const store = useTerminal();
  const confirmation = store.confirmation;
  const focus = store.host.useOverlayFocus(confirmation !== null);
  const stop = confirmation?.action === "stop";
  const close = () => store.setConfirmation(null);
  useEffect(() => {
    if (confirmation && confirmation.sessionId !== store.host.activeSessionId) store.setConfirmation(null);
  }, [confirmation, store.host.activeSessionId, store.setConfirmation]);
  return <Modal {...focus} opened={confirmation !== null} onClose={close} title={stop ? "Stop terminal?" : "Restart terminal?"} withCloseButton={false} centered size="xs">
    {stop && <Text size="sm" c="dimmed" mb="md">This ends the shell and all processes started in it. Unsaved editor changes will be lost.</Text>}
    <Group justify="flex-end" gap="xs">
      <Button variant="subtle" color="gray" onClick={close}>Cancel</Button>
      <Button color="red" disabled={!store.host.connected} onClick={() => {
        if (!confirmation) return;
        close();
        void store.action(confirmation.sessionId, confirmation.action, confirmation.generation);
      }}>{stop ? "Stop terminal" : "Restart terminal"}</Button>
    </Group>
  </Modal>;
}
