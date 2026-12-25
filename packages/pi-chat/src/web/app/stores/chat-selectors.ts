import type { ChatSnapshot } from "./chat-store.js";

function pick<T, K extends keyof T>(value: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map(key => [key, value[key]])) as Pick<T, K>;
}
const navigationKeys = ["serverInstanceId", "tabs", "activeSessionId", "viewClosed", "catalogue", "appFeatures", "openingTabs", "closingSessionIds", "tabsKnown", "catalogueKnown", "connection", "error"] as const;

export const selectSettings = (chat: ChatSnapshot) => ({ serverEndpoint: chat.serverEndpoint, app: pick(chat.app, ["connection", "error"]) });
export const selectNavigation = (chat: ChatSnapshot) => ({
  ...chat.commands,
  app: pick(chat.app, navigationKeys), inbox: chat.inbox,
  state: pick(chat.state, ["projectPath", "sessionPath", "status"]),
});
export const selectQuickOpen = (chat: ChatSnapshot) => ({
  ...selectNavigation(chat), state: pick(chat.state, ["status", "actions", "prompts"]),
});
export const selectComposer = (chat: ChatSnapshot) => ({
  ...chat.commands,
  app: pick(chat.app, ["tabs", "activeSessionId", "viewClosed", "closingSessionIds", "tabsKnown", "openingTabs", "connection", "error"]),
  state: pick(chat.state, ["sessionId", "sessionPath", "status", "actions", "prompts", "widgets", "footer", "steeringMessages", "error"]),
  promptPresentation: chat.promptPresentation,
});
export const selectTranscript = (chat: ChatSnapshot) => ({ state: pick(chat.state, ["sessionId", "messages", "draft", "status"]), connected: chat.app.connection === "open" });
export const selectPrompts = (chat: ChatSnapshot) => ({ app: pick(chat.app, ["serverInstanceId", "activeSessionId"]), promptPresentation: chat.promptPresentation });
export const selectLayout = (chat: ChatSnapshot) => ({ app: pick(chat.app, ["tabs", "activeSessionId", "viewClosed", "closingSessionIds", "tabsKnown", "openingTabs"]), state: pick(chat.state, ["widgets"]) });
export const selectKeyboard = (chat: ChatSnapshot) => ({ abort: chat.abort, state: pick(chat.state, ["status", "prompts"]), minimized: chat.promptPresentation.minimized });
export const selectPlugins = (chat: ChatSnapshot) => ({ request: chat.request, createAndFocusSession: chat.createAndFocusSession, openSession: chat.openSession, focusTab: chat.focusTab, serverEndpoint: chat.serverEndpoint, app: pick(chat.app, ["tabs", "activeSessionId", "connection"]), state: pick(chat.state, ["projectPath"]) });
export const selectInbox = (chat: ChatSnapshot) => chat.inbox;
export const selectReplacement = (chat: ChatSnapshot) => chat.app.replacement;

/** Lifecycle input excludes transcripts, but retains all navigation/reconciliation fields. */
export const selectInboxInput = (chat: ChatSnapshot) => pick(chat.app, [...navigationKeys, "closingRuntimePaths"]);
export const selectPromptInput = (chat: ChatSnapshot) => ({
  serverInstanceId: chat.app.serverInstanceId, activeSessionId: chat.app.activeSessionId, connection: chat.app.connection,
  sessions: chat.promptSessions,
  respond: chat.respondToPrompt,
});
