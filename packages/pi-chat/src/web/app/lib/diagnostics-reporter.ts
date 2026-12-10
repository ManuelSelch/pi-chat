export type DiagnosticEvent =
  | { kind: "requestTimeout"; requestId: string; method: string; contractId?: string; pluginMethod?: string; timeoutMs: number; visibility: DocumentVisibilityState }
  | { kind: "mainThreadStall"; durationMs: number; visibility: DocumentVisibilityState };

const FLUSH_MS = 5_000;
const MAX_EVENTS = 50;

/** The server's HTTP diagnostics endpoint beside its WebSocket endpoint. */
export function diagnosticsUrl(endpoint: string): string {
  const url = new URL(endpoint);
  return `${url.protocol === "wss:" ? "https:" : "http:"}//${url.host}/diagnostics`;
}

/** Batches events into the server log; reporting must never disturb the page. */
export function createDiagnosticsReporter(endpoint: string, send: (url: string, body: string) => void) {
  const url = diagnosticsUrl(endpoint);
  let events: DiagnosticEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    const batch = events; events = [];
    try { send(url, JSON.stringify({ events: batch })); } catch { /* Diagnostics are best effort. */ }
  };
  return {
    record(event: DiagnosticEvent): void {
      if (events.length >= MAX_EVENTS) return;
      events.push(event);
      timer ??= setTimeout(flush, FLUSH_MS);
    },
    dispose(): void { if (timer !== undefined) clearTimeout(timer); timer = undefined; events = []; },
  };
}
