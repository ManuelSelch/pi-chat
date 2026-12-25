import { SDKError, type ClientState, type ReadonlyDeep, type PiClient, type CancellationSignal, type UiPromptResult } from "@manuelselch/pi-sdk";
import type { useInboxLifecycle } from "../../features/sessions/inbox/hooks/use-inbox-lifecycle.js";
import type { usePromptPresentation } from "../../features/extensions/prompts/hooks/use-prompt-presentation.js";
import type { EndpointPreference } from "../../features/settings/server/utils/endpoint.js";
import { sameSessionPath } from "../../features/sessions/utils/session-projection.js";
import { activeSession, initialAppState, reduceAppMessage, type AppAction, type AppState } from "./app-state.js";
import { bindPiChat } from "../lib/sdk-binding.js";

type Inbox = ReturnType<typeof useInboxLifecycle>;
type PromptPresentation = ReturnType<typeof usePromptPresentation>;
const emptyInbox: Inbox = { later: [], archivingPaths: [], pending: false, error: undefined, select: async () => {}, park: async () => {}, resume: async () => {}, archive: async () => {}, dismissError: () => {} };
const emptyPrompts: PromptPresentation = { prompt: undefined, draft: undefined, update: () => {}, respond: () => {}, disabled: true, minimized: false, minimize: () => {}, reopen: () => {} };

/** One coordinated SDK binding, synchronous navigation, and stable command identities. */
export function createChatStore(serverEndpoint: EndpointPreference, initial = initialAppState) {
  let app = initial;
  let client: PiClient | undefined;
  let source: ReadonlyDeep<ClientState> | undefined;
  let inbox = emptyInbox;
  let promptPresentation = emptyPrompts;
  let promptSessions = Object.fromEntries(Object.entries(app.sessions).map(([id, session]) => [id, { prompts: session.prompts }]));
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of [...listeners]) listener(); };
  const dispatch = (action: AppAction) => {
    const next = reduceAppMessage(app, action, source);
    if (action.type === "sdkState") source = action.state;
    if (next === app) return;
    if (next.sessions !== app.sessions) {
      const message = action.type === "sdkState" ? action.message : undefined;
      if (message?.type === "event" && "sessionId" in message && message.sessionId !== undefined && message.event !== "session.closed") {
        const id = message.sessionId;
        const prompts = next.sessions[id]?.prompts;
        if (prompts && prompts !== promptSessions[id]?.prompts) promptSessions = { ...promptSessions, [id]: { prompts } };
      } else {
        const entries = Object.entries(next.sessions);
        if (entries.length !== Object.keys(promptSessions).length || entries.some(([id, session]) => session.prompts !== promptSessions[id]?.prompts))
          promptSessions = Object.fromEntries(entries.map(([id, session]) => [id, { prompts: session.prompts }]));
      }
    }
    app = next; refresh();
  };
  const requireClient = () => {
    if (!client) throw new SDKError("notConnected", "Not connected to the Pi Chat server yet.");
    return client;
  };
  const request = <T,>(invoke: (client: PiClient) => Promise<T>): Promise<T> => {
    try { return invoke(requireClient()); } catch (error) { return Promise.reject(error); }
  };
  const control = (invoke: (client: PiClient) => unknown, optimistic: { opening?: boolean; closingSessionId?: string } = {}) => {
    const owner = client;
    const failed = (error: unknown) => { if (client === owner) dispatch({ type: "commandFailed", error: error instanceof Error ? error.message : String(error), ...optimistic }); };
    try { const result = invoke(requireClient()); if (result instanceof Promise) void result.catch(failed); }
    catch (error) { failed(error); }
  };
  const target = (sessionId?: string) => sessionId ?? snapshot.app.activeSessionId;
  const openRuntime = (invoke: (client: PiClient) => Promise<string>) => {
    dispatch({ type: "openPending" }); const owner = client;
    void request(invoke).then(sessionId => { if (client === owner) dispatch({ type: "sessionOpened", sessionId }); }, (error: unknown) => {
      if (client !== owner) return;
      const message = error instanceof Error ? error.message : String(error);
      dispatch({ type: "commandFailed", opening: true, error: error instanceof SDKError && error.outcome === "unknown" ? `${message} The server outcome is unknown; no retry was sent.` : message });
    });
  };
  const openSession = (path: string) => openRuntime(client => client.openSession(path));
  const newSession = (path?: string) => openRuntime(client => client.createSession(path || undefined));
  const closeTab = (sessionId: string) => {
    dispatch({ type: "closePending", sessionId });
    control(client => client.closeSession(sessionId), { closingSessionId: sessionId });
  };
  const commands = {
    request,
    showHome: () => dispatch({ type: "closeView" }),
    closeView: (options?: { preserveDraft: boolean }) => {
      const session = snapshot.state;
      if (options?.preserveDraft !== true && !session.draft && !session.prompts.length && session.messages.every(message => message.role === "notice" || message.role === "bash")) closeTab(target());
      dispatch({ type: "closeView" });
    },
    createAndFocusSession: async (path: string, signal?: CancellationSignal) => {
      const owner = requireClient();
      const connection = owner.getState().connectionId;
      const id = await owner.createSession(path, { signal });
      if (!signal?.aborted && client === owner && owner.getState().connectionId === connection) dispatch({ type: "focusSession", sessionId: id });
      return id;
    },
    completeCommandArguments: (sessionId: string, name: string, prefix: string, signal?: AbortSignal) => request(client => client.completeCommandArguments(sessionId, name, prefix, { signal })),
    openSession, newSession, closeTab,
    openProject: (path: string) => {
      const history = app.catalogue.projects.find(project => project.path === path)?.sessions.filter(session => session.archivedAt === undefined).toSorted((a, b) => b.modified - a.modified)[0];
      if (history) openSession(history.path); else newSession(path);
    },
    prompt: (message: string, sessionId?: string) => {
      const id = target(sessionId); dispatch({ type: "clearError", sessionId: id }); control(client => client.prompt(id, message));
    },
    abort: (sessionId?: string) => {
      const id = target(sessionId); dispatch({ type: "clearError", sessionId: id }); control(client => client.abort(id));
    },
    respondToPrompt: (promptId: string, result: UiPromptResult, sessionId?: string) => request(client => client.respondToPrompt(target(sessionId), promptId, result)).catch((error: unknown) => {
      dispatch({ type: "commandFailed", error: error instanceof Error ? error.message : String(error) }); throw error;
    }),
    focusTab: (sessionId: string) => dispatch({ type: "focusSession", sessionId }),
    dismissError: (sessionId?: string) => dispatch({ type: "clearError", sessionId: target(sessionId) }),
  };
  const present = () => {
    const selectedPath = app.tabs.find(tab => tab.sessionId === app.activeSessionId)?.sessionPath;
    return selectedPath && inbox.archivingPaths.some(path => sameSessionPath(path, selectedPath)) ? { ...app, activeSessionId: "", viewClosed: true } : app;
  };
  const buildSnapshot = () => {
    const presented = present();
    return { ...commands, commands, app: presented, state: activeSession(presented), serverEndpoint, inbox, promptPresentation, promptSessions };
  };
  let snapshot = buildSnapshot();
  function refresh() { snapshot = buildSnapshot(); notify(); }

  return {
    getSnapshot: () => snapshot,
    getApp: () => app,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispatch,
    setPresentation(nextInbox: Inbox, nextPrompts: PromptPresentation) {
      if (inbox === nextInbox && promptPresentation === nextPrompts) return;
      inbox = nextInbox; promptPresentation = nextPrompts; refresh();
    },
    bind(next: PiClient) {
      client = next;
      source = undefined;
      const unbind = bindPiChat(next, dispatch);
      return () => { unbind(); if (client === next) client = undefined; };
    },
  };
}

export type ChatStore = ReturnType<typeof createChatStore>;
export type ChatSnapshot = ReturnType<ChatStore["getSnapshot"]>;
export type ChatController = Omit<ChatSnapshot, "promptPresentation" | "promptSessions" | "commands">;
export type { AppState };
