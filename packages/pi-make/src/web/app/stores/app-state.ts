import type { ClientState, ReadonlyDeep, ServerMessage, ProjectCatalogue, WebFeature } from "@manuelselch/pi-sdk";
import type { AppTab } from "../../types/view-types.js";
import { initialChatState, projectChatState, type ChatState } from "./chat-state.js";

export type AppAction =
  | { type: "sdkState"; state: ReadonlyDeep<ClientState>; message?: ReadonlyDeep<ServerMessage> }
  | { type: "clearError"; sessionId?: string }
  | { type: "focusSession"; sessionId: string }
  | { type: "closeView" }
  | { type: "sessionOpened"; sessionId: string }
  | { type: "openPending" }
  | { type: "closePending"; sessionId: string }
  | { type: "commandFailed"; error: string; opening?: boolean; closingSessionId?: string };

/** Transient handover record for one runtime replacement; consumed by the draft provider. */
export interface SessionReplacement {
  revision: number;
  previousSessionId: string;
  sessionId: string;
  previousSessionPath?: string;
  sessionPath?: string;
}

export interface AppState {
  serverInstanceId?: string;
  tabs: ReadonlyDeep<AppTab[]>;
  activeSessionId: string;
  viewClosed?: boolean;
  /** Views share SDK projections, adding browser-owned transient transcript notices. */
  sessions: Record<string, ChatState>;
  /** Closing runtime paths needed to reconcile browser-owned Later membership. */
  closingRuntimePaths: readonly string[];
  catalogue: ReadonlyDeep<ProjectCatalogue>;
  appFeatures: ReadonlyDeep<WebFeature[]>;
  openingTabs: number;
  closingSessionIds: string[];
  tabsKnown: boolean;
  /** Revision zero is the server cold-start placeholder, before discovery. */
  catalogueKnown: boolean;
  connection: "connecting" | "open";
  error?: string;
  /** Latest runtime replacement, kept for the draft-handover effect. */
  replacement?: SessionReplacement;
  /** A requested selection that appears with the next inventory update. */
  pendingFocusSessionId?: string;
}

export const initialAppState: AppState = {
  tabs: [], activeSessionId: "", viewClosed: true, sessions: {}, closingRuntimePaths: [],
  catalogue: { projects: [] }, appFeatures: [], openingTabs: 0, closingSessionIds: [],
  tabsKnown: false, catalogueKnown: false, connection: "connecting",
};

export function atHome(state: Pick<AppState, "tabsKnown" | "openingTabs" | "viewClosed" | "tabs" | "closingSessionIds">): boolean {
  return state.tabsKnown && state.openingTabs === 0 && (state.viewClosed === true || visibleTabs(state).length === 0);
}
export function visibleError(state: Pick<AppState, "error">, session: Pick<ChatState, "error">): string | undefined {
  return state.error ?? session.error;
}
export function visibleTabs(state: Pick<AppState, "tabs" | "closingSessionIds">): ReadonlyDeep<AppTab>[] {
  return state.tabs.filter((tab) => !state.closingSessionIds.includes(tab.sessionId));
}
export function activeSession(state: AppState): ChatState {
  if (state.viewClosed) return initialChatState;
  const selected = Object.hasOwn(state.sessions, state.activeSessionId) ? state.sessions[state.activeSessionId] : undefined;
  if (selected) return selected;
  // A selected runtime whose snapshot has not arrived yet is empty, never another session's state.
  if (state.activeSessionId) return initialChatState;
  return Object.values(state.sessions)[0] ?? initialChatState;
}

/** Application presentation only; PiClient is the sole wire/projection owner. */
export function reduceAppMessage(state: AppState, action: AppAction, source?: ReadonlyDeep<ClientState>): AppState {
  if (action.type === "closeView") return { ...state, activeSessionId: "", viewClosed: true };
  if (action.type === "focusSession") return state.tabs.some(tab => tab.sessionId === action.sessionId)
    ? { ...state, activeSessionId: action.sessionId, viewClosed: false, pendingFocusSessionId: undefined }
    : { ...state, pendingFocusSessionId: action.sessionId };
  if (action.type === "sessionOpened") return { ...state, activeSessionId: action.sessionId, viewClosed: false, error: undefined, openingTabs: Math.max(0, state.openingTabs - 1) };
  if (action.type === "openPending") return { ...state, openingTabs: state.openingTabs + 1 };
  if (action.type === "closePending") {
    return state.closingSessionIds.includes(action.sessionId) ? state : { ...state, closingSessionIds: [...state.closingSessionIds, action.sessionId] };
  }
  if (action.type === "commandFailed") return {
    ...state, error: action.error,
    openingTabs: action.opening ? Math.max(0, state.openingTabs - 1) : state.openingTabs,
    closingSessionIds: state.closingSessionIds.filter((id) => id !== action.closingSessionId),
  };
  if (action.type === "clearError") return state.error === undefined ? state : { ...state, error: undefined };

  const { state: sdk, message } = action;
  if (sdk === source) return state;
  const replacementEvent = message?.type === "event" && message.event === "session.replaced" ? message.data : undefined;
  let sessions = state.sessions;
  if (sdk.sessions !== source?.sessions) {
    const id = message?.type === "event" && "sessionId" in message ? message.sessionId : undefined;
    const singleSession = id && source && sdk.serverInstanceId === source.serverInstanceId
      && message?.type === "event" && message.event !== "session.replaced" && message.event !== "session.closed";
    if (singleSession) {
      const next = sdk.sessions[id];
      if (next && next !== source.sessions[id])
        sessions = { ...sessions, [id]: projectChatState(next, sessions[id], message, source.sessions[id]) };
    } else {
      sessions = Object.fromEntries(Object.entries(sdk.sessions).map(([sessionId, next]) => {
        const previous = Object.hasOwn(state.sessions, sessionId) ? state.sessions[sessionId] : undefined;
        const previousSource = source?.sessions[sessionId];
        const event = message && "sessionId" in message && message.sessionId === sessionId ? message : undefined;
        return [sessionId, previousSource === next && previous ? previous : projectChatState(next, previous, event, previousSource)];
      }));
    }
  }
  const inventoryChanged = sdk.inventory !== source?.inventory;
  if (!inventoryChanged && !replacementEvent && sdk.connection === source?.connection && sdk.catalogue === source?.catalogue && sdk.projectsRevision === source?.projectsRevision && sdk.features === source?.features && sdk.serverInstanceId === source?.serverInstanceId)
    return sessions === state.sessions ? state : { ...state, sessions };
  const tabs = inventoryChanged ? sdk.inventory.map(tab => ({ ...tab, status: tab.status === "closing" ? "blocked" as const : tab.status })) : state.tabs;
  const closingRuntimePaths = inventoryChanged ? sdk.inventory.flatMap(tab => tab.status === "closing" && tab.sessionPath ? [tab.sessionPath] : []) : state.closingRuntimePaths;
  // A runtime switch replaces the selected identity; transfer focus before
  // treating a missing selected runtime as a closed conversation.
  const replacement = replacementEvent;
  const selectedId = replacement?.previousSessionId === state.activeSessionId ? replacement.snapshot.sessionId : state.activeSessionId;
  const selectedRemoved = state.connection === "open" && sdk.connection.phase === "ready"
    && state.tabs.some(tab => tab.sessionId === state.activeSessionId)
    && !tabs.some(tab => tab.sessionId === selectedId);
  const viewClosed = state.viewClosed || selectedRemoved;
  const replacementRecord: SessionReplacement | undefined = replacement ? {
    revision: (state.replacement?.revision ?? 0) + 1,
    previousSessionId: replacement.previousSessionId,
    sessionId: replacement.snapshot.sessionId,
    ...(state.sessions[replacement.previousSessionId]?.sessionPath ? { previousSessionPath: state.sessions[replacement.previousSessionId]!.sessionPath } : {}),
    ...(replacement.snapshot.sessionPath ? { sessionPath: replacement.snapshot.sessionPath } : {}),
  } : state.replacement;
  // A focus requested before the tab existed applies once its runtime arrives.
  const pendingFocus = state.pendingFocusSessionId && tabs.some(tab => tab.sessionId === state.pendingFocusSessionId) ? state.pendingFocusSessionId : undefined;
  const activeId = viewClosed ? "" : pendingFocus ?? (tabs.some(tab => tab.sessionId === selectedId) ? selectedId : tabs[0]?.sessionId ?? "");
  let next: AppState = { ...state, serverInstanceId: sdk.serverInstanceId, sessions, closingRuntimePaths,
    tabs, viewClosed, activeSessionId: activeId,
    ...(pendingFocus ? { pendingFocusSessionId: undefined } : {}),
    closingSessionIds: tabs === state.tabs ? state.closingSessionIds : state.closingSessionIds.filter(id => tabs.some(tab => tab.sessionId === id)),
    catalogue: sdk.catalogue, catalogueKnown: sdk.projectsRevision > 0, appFeatures: sdk.features, replacement: replacementRecord };
  if (sdk.connection.phase === "ready") next = { ...next, tabsKnown: true, connection: "open", error: state.connection === "open" ? state.error : undefined };
  else {
    const { phase, error } = sdk.connection;
    if (phase === "reconnecting") next = { ...next, connection: "connecting", error: "Waiting for the Pi Chat server…" };
    else if (phase === "failed") next = { ...next, connection: "connecting", error: `${error?.message ?? "Connection failed."} Reload to reconnect.` };
    else next = { ...next, connection: "connecting" };
  }
  return next;
}
