import { useMemo } from "react";
import { visibleTabs, type AppState } from "../../../../app/stores/app-state.js";
import { inboxRows } from "../utils/inbox-model.js";

export function useInboxRows(app: Pick<AppState, "tabs" | "closingSessionIds" | "catalogue">, later: readonly { path?: string }[], archivingPaths: readonly string[] = []) {
  const { tabs, closingSessionIds, catalogue } = app;
  return useMemo(() => inboxRows(visibleTabs({ tabs, closingSessionIds }), catalogue, new Set([...archivingPaths, ...later.flatMap(row => row.path ? [row.path] : [])])), [tabs, closingSessionIds, catalogue, later, archivingPaths]);
}
