import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { useConfirmDialog } from "../components/confirm/ConfirmDialogProvider.js";
import { useHasSessionDrafts } from "../features/sessions/drafts/stores/SessionDraftProvider.js";
import { reloadWorkspace } from "../features/settings/server/lib/endpoint-store.js";
import { saveWorkspaceTarget, workspaceEndpointLabel, type WorkspaceTarget } from "../features/settings/server/lib/workspace-target.js";

export const WorkspaceTargetContext = createContext<WorkspaceTarget | undefined>(undefined);

interface WorkspaceConnection {
  target: WorkspaceTarget;
  capability: NonNullable<PluginUIHost["workspaceConnection"]>;
  error?: string;
}
export const WorkspaceConnectionContext = createContext<WorkspaceConnection | undefined>(undefined);
export const useWorkspaceConnection = () => useContext(WorkspaceConnectionContext);

export function useWorkspaceConnectionController(hasPluginDrafts: () => boolean, reload = reloadWorkspace): WorkspaceConnection | undefined {
  const target = useContext(WorkspaceTargetContext);
  const { confirm } = useConfirmDialog();
  const drafts = useHasSessionDrafts();
  const busy = useRef(false);
  const [error, setError] = useState<string>();
  const select = useCallback(async (endpoint: string | null) => {
    if (!target || busy.current) return false;
    if (endpoint === null ? !target.switched : endpoint === target.active.endpoint) return false;
    busy.current = true;
    setError(undefined);
    try {
      if ((drafts || hasPluginDrafts()) && !await confirm({
        title: "Switch servers?",
        body: "Reloading discards unsent drafts in all tabs. Running sessions stay on their server.",
        confirmLabel: "Continue",
      })) return false;
      const failure = saveWorkspaceTarget(endpoint, window.location.protocol);
      if (failure) { setError(failure); throw new Error(failure); }
      reload();
      return true;
    } finally { busy.current = false; }
  }, [target, drafts, hasPluginDrafts, confirm, reload]);
  const capability = useMemo(() => target && ({
    homeEndpoint: target.base.endpoint,
    homeLabel: workspaceEndpointLabel(target.base.endpoint),
    select,
  }), [target, select]);
  return target && capability ? { target, capability, error } : undefined;
}
