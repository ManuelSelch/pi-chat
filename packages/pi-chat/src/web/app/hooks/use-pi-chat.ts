import { useEffect, useLayoutEffect, useState } from "react";
import { PiClient } from "@manuelselch/pi-sdk";
import { useInboxLifecycle } from "../../features/sessions/inbox/hooks/use-inbox-lifecycle.js";
import { usePromptPresentation } from "../../features/extensions/prompts/hooks/use-prompt-presentation.js";
import { browserTransport } from "../lib/browser-transport.js";
import { createDiagnosticsReporter } from "../lib/diagnostics-reporter.js";
import { defaultWorkspaceEndpoint } from "../../features/settings/server/lib/endpoint-store.js";
import { serverEndpoint as toServerEndpoint } from "../../features/settings/server/lib/servers-store.js";
import { bindDesktopSession } from "../lib/desktop-session.js";
import { createChatStore, type ChatSnapshot } from "../stores/chat-store.js";
import { selectInboxInput, selectPromptInput } from "../stores/chat-selectors.js";
import { useChatSelector } from "./use-chat-selector.js";

type RequestTimeoutDetails = { method: string; contractId?: string; pluginMethod?: string; timeoutMs: number };
const MAIN_THREAD_STALL_MS = 1_000;

const sendDiagnostics = (url: string, body: string) => {
  void fetch(url, { method: "POST", mode: "no-cors", keepalive: true, headers: { "content-type": "text/plain" }, body }).catch(() => undefined);
};

/** Long tasks of at least one second; unsupported browsers report nothing. */
function watchMainThreadStalls(report: (durationMs: number) => void): () => void {
  if (typeof PerformanceObserver === "undefined") return () => {};
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) if (entry.duration >= MAIN_THREAD_STALL_MS) report(Math.round(entry.duration));
  });
  try { observer.observe({ type: "longtask" }); } catch { return () => {}; }
  return () => observer.disconnect();
}

/** React owns the lifetime; one store coordinates SDK messages and browser presentation. */
export function usePiChatStore(selectedOrigin?: string | null) {
  const [store] = useState(() => createChatStore(selectedOrigin
    ? { endpoint: toServerEndpoint(selectedOrigin), override: "", hasStoredOverride: false }
    : defaultWorkspaceEndpoint()));
  const app = useChatSelector(store, selectInboxInput);
  const promptInput = useChatSelector(store, selectPromptInput);
  const { request, focusTab, serverEndpoint } = store.getSnapshot();
  const inbox = useInboxLifecycle(app, serverEndpoint.endpoint, {
    close: id => request(client => client.closeSession(id)),
    open: path => request(client => client.openSession(path)),
    archive: (path, archived) => request(client => client.archiveSession(path, archived)),
    focus: focusTab,
  });
  const promptPresentation = usePromptPresentation(promptInput);
  useLayoutEffect(() => store.setPresentation(inbox, promptPresentation), [store, inbox, promptPresentation]);

  useEffect(() => {
    const client = new PiClient({ endpoint: serverEndpoint.endpoint, transport: browserTransport });
    const unbind = store.bind(client);
    const unbindDesktop = bindDesktopSession(store, window, !!selectedOrigin);
    const diagnostics = createDiagnosticsReporter(serverEndpoint.endpoint, sendDiagnostics);
    const stopStalls = watchMainThreadStalls(durationMs => diagnostics.record({ kind: "mainThreadStall", durationMs, visibility: document.visibilityState }));
    const stopErrors = client.onError(error => {
      if (error.code === "listenerError") console.warn("[pi-chat] SDK subscriber failed", error);
      if (error.code === "timeout") diagnostics.record({ kind: "requestTimeout", requestId: error.requestId ?? "", ...error.details as RequestTimeoutDetails, visibility: document.visibilityState });
    });
    client.start(); // SDK defers a tick, so StrictMode's probe never opens a socket.
    return () => { unbindDesktop(); unbind(); stopErrors(); stopStalls(); diagnostics.dispose(); client.dispose(); };
  }, [store, serverEndpoint, selectedOrigin]);
  return store;
}

const selectController = ({ commands: _commands, promptSessions: _sessions, promptPresentation: _prompts, ...controller }: ChatSnapshot) => controller;

/** Whole-controller observer for behavioral hook tests; UI uses narrow selectors. */
export function usePiChat() {
  return useChatSelector(usePiChatStore(), selectController);
}
