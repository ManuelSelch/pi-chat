import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { PluginFileLinkContext } from "@manuelselch/pi-sdk/plugins";
import { filesAgentViewContract, maxSelectionCharacters, type FilesAnswer, type FilesCall } from "../../agent-view-contract.js";
import { fileLineCount } from "../../domain/file-lines.js";
import { makeScope, useFileViewer } from "../stores/FileViewerProvider.js";
import { allowsFilesAccess } from "../stores/agent-access.js";

function subscribeVisibility(update: () => void) {
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}

export function useFilesAgentView(context: PluginFileLinkContext) {
  const { host, navigate, readSelection } = useFileViewer();
  const visible = useSyncExternalStore(subscribeVisibility, () => !document.hidden, () => false);
  const scope = makeScope(context.viewSessionId === host.activeSessionId ? host.activeSessionId : null, host.projectPath);
  const sessionId = host.connected && context.openBesideChat && visible ? scope?.sessionId : undefined;
  const { serverEndpoint, request } = host;
  const latest = useRef({ context, scope, sessionId, serverEndpoint });
  useLayoutEffect(() => { latest.current = { context, scope, sessionId, serverEndpoint }; });

  useEffect(() => {
    if (!sessionId || !serverEndpoint) return;
    const controller = new AbortController();
    const viewId = crypto.randomUUID();

    function current() {
      const current = latest.current;
      if (controller.signal.aborted || document.hidden || !current.scope || current.sessionId !== sessionId || current.serverEndpoint !== serverEndpoint) return null;
      return { context: current.context, scope: current.scope };
    }

    async function handle({ action }: FilesCall): Promise<FilesAnswer> {
      const view = current();
      if (!view) return { kind: "noView" };
      if (!allowsFilesAccess(serverEndpoint, action.kind)) return { kind: "denied" };
      if (action.kind === "see") {
        const text = readSelection(view.scope).slice(0, maxSelectionCharacters);
        return text ? { kind: "selection", text } : { kind: "noSelection" };
      }
      const file = await navigate(view.scope, action.path, action.line, undefined, candidate => {
        const next = current();
        return next?.scope.key === view.scope.key && allowsFilesAccess(serverEndpoint, "open") &&
          action.line <= fileLineCount(candidate.content) && !!next.context.openBesideChat?.("file-viewer.files");
      });
      if (!current()) return { kind: "noView" };
      if (!allowsFilesAccess(serverEndpoint, "open")) return { kind: "denied" };
      return { kind: file ? "opened" : "openFailed" };
    }

    void request(async client => {
      const rpc = client.plugin(filesAgentViewContract);
      try {
        while (current()) {
          const call = await rpc.listen({ sessionId, viewId }, { signal: controller.signal });
          if (!call) continue;
          const answer = await handle(call).catch((): FilesAnswer => ({ kind: "openFailed" }));
          await rpc.complete({ viewId, id: call.id, answer }, { signal: controller.signal });
        }
      } finally {
        await rpc.leave({ viewId }).catch(() => undefined);
      }
    }).catch(() => undefined);

    return () => { controller.abort(); };
  }, [sessionId, serverEndpoint, request, navigate, readSelection]);
}
