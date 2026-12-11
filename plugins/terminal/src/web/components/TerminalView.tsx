import type { RefObject } from "react";
import { Alert, Button, Text } from "@mantine/core";

export interface TerminalViewProps {
  sessionId: string; connected: boolean; busy: boolean; ready: boolean;
  error: string | null; gap: boolean; stopped: boolean;
  mount: RefObject<HTMLDivElement | null>;
  onRetry(): void;
  onStart(): void;
}
export function TerminalView({ sessionId, connected, busy, ready, error, gap, stopped, mount, onRetry, onStart }: TerminalViewProps) {
  return <section aria-label="Terminal" data-session-id={sessionId} aria-busy={busy || !ready || !connected} className="flex h-full min-h-0 flex-col">
    {!connected && <div role="status" className="px-3 py-1 text-sm text-(--mantine-color-dimmed)">Disconnected. Reconnecting will reattach this terminal.</div>}
    {error && <Alert color="red" title="Terminal unavailable"><Text size="sm">{error}</Text><Button size="compact-xs" variant="subtle" disabled={!connected || busy} onClick={onRetry}>Retry connection</Button></Alert>}
    {gap && <div role="status" className="px-3 py-1 text-sm text-(--mantine-color-dimmed)">Earlier terminal output was truncated.</div>}
    <div ref={mount} data-testid="terminal-emulator" data-keyboard-owner className="min-h-0 flex-1 bg-(--mantine-color-body) p-2 text-(--mantine-color-text)" />
    {stopped && <div className="flex items-center gap-3 p-3"><Text size="sm" c="dimmed">Terminal stopped</Text><Button size="xs" variant="light" color="gray" disabled={!connected || busy} onClick={onStart}>Start terminal</Button></div>}
  </section>;
}
