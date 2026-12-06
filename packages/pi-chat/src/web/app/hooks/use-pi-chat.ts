import { useEffect, useLayoutEffect, useState } from "react";
import { PiClient } from "@manuelselch/pi-sdk";
import { useInboxLifecycle } from "../../features/sessions/inbox/hooks/use-inbox-lifecycle.js";
import { usePromptPresentation } from "../../features/extensions/prompts/hooks/use-prompt-presentation.js";
import { browserTransport } from "../lib/browser-transport.js";
import { loadEndpoint } from "../../features/settings/server/index.js";
import { createChatStore, type ChatSnapshot } from "../stores/chat-store.js";
import { selectInboxInput, selectPromptInput } from "../stores/chat-selectors.js";
import { useChatSelector } from "./use-chat-selector.js";

/** React owns the lifetime; one store coordinates SDK messages and browser presentation. */
export function usePiChatStore() {
  const [store] = useState(() => createChatStore(loadEndpoint(window.location)));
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
    const stopErrors = client.onError(error => {
      if (error.code === "listenerError") console.warn("[pi-chat] SDK subscriber failed", error);
    });
    client.start(); // SDK defers a tick, so StrictMode's probe never opens a socket.
    return () => { unbind(); stopErrors(); client.dispose(); };
  }, [store, serverEndpoint]);
  return store;
}

const selectController = ({ commands: _commands, promptSessions: _sessions, promptPresentation: _prompts, openFile: _openFile, ...controller }: ChatSnapshot) => controller;

/** Whole-controller observer for behavioral hook tests; UI uses narrow selectors. */
export function usePiChat() {
  return useChatSelector(usePiChatStore(), selectController);
}
