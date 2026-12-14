import { useCallback, useEffect, useRef, useState } from "react";
import { activityContract, type ActivityRange, type ActivitySnapshot } from "../contract.js";
import { useTokenUsageHost } from "../../web/stores/TokenUsageProvider.js";

export type ActivityQuery = { status: "loading" } | { status: "error"; message: string }
  | { status: "noSession" | "noHistory" } | { status: "ready"; value: ActivitySnapshot };

export function useActivity(scope: string, range: ActivityRange) {
  const { connected, activeSessionId, request } = useTokenUsageHost();
  const sessionId = scope === "current" ? activeSessionId : null;
  const [state, setState] = useState<ActivityQuery>({ status: "loading" });
  const [projects, setProjects] = useState<ActivitySnapshot["availableProjects"]>([]);
  const [revision, setRevision] = useState(0);
  const forced = useRef(false);

  useEffect(() => {
    if (scope === "current" && !sessionId) { setState({ status: "noSession" }); return; }
    if (!connected) { setState({ status: "loading" }); return; }
    const controller = new AbortController();
    const refresh = forced.current;
    forced.current = false;
    setState({ status: "loading" });
    void (async () => {
      try {
        const result = await request(client => {
          // Public runtime IDs are not persisted Pi session IDs. Use the SDK's
          // saved path to identify this conversation's recorded history.
          const mirror = client.getState();
          const sessionPath = sessionId ? mirror.sessions[sessionId]?.sessionPath
            ?? mirror.inventory.find(session => session.sessionId === sessionId)?.sessionPath : undefined;
          if (scope === "current" && !sessionPath) return Promise.resolve(null);
          const input = {
            refresh, range,
            scope: scope === "current" ? { kind: "session" as const, sessionPath: sessionPath! }
              : scope.startsWith("project:") ? { kind: "project" as const, project: scope.slice(8) }
              : { kind: "all" as const },
          };
          return client.plugin(activityContract).snapshot(input, { signal: controller.signal });
        });
        if (controller.signal.aborted) return;
        if (result === null) { setState({ status: "noHistory" }); return; }
        if (!result.ok) { setState({ status: "error", message: result.error.message }); return; }
        setProjects(result.value.availableProjects);
        setState({ status: "ready", value: result.value });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: "error", message: error instanceof Error ? error.message : "Unable to read activity." });
      }
    })();
    return () => controller.abort();
  }, [scope, range, sessionId, connected, request, revision]);

  const refresh = useCallback(() => { forced.current = true; setRevision(value => value + 1); }, []);
  return { state, projects, hasSession: activeSessionId !== null, canRefresh: connected && (scope !== "current" || !!sessionId), refresh };
}
