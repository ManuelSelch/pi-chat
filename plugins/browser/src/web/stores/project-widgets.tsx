import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PluginSidePanelTabs, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { projectWidgetContract, type ProjectWidget, type ProjectWidgetDetails } from "../../project-widget-contract.js";
import { canEmbedManagedPreviews } from "../../domain/preview-url.js";

const empty: Snapshot = { widgets: [] };
const configTab = ":configuration";
const indicators = {
  stopped: { tone: "neutral", label: "Stopped" }, starting: { tone: "busy", label: "Starting" },
  ready: { tone: "success", label: "Running" }, stopping: { tone: "busy", label: "Stopping" },
  failed: { tone: "error", label: "Launch failed" },
} as const;
interface Snapshot { widgets: ProjectWidget[]; error?: string }
interface Action { key: string; id: string; method: "start" | "stop" }

function useProjectWidgetStore({ host }: Pick<PluginUIProviderProps<ReactNode>, "host">) {
  const { activeSessionId: sessionId, projectPath, serverEndpoint } = host;
  const local = canEmbedManagedPreviews(serverEndpoint, window.location.host);
  const connected = host.connected && local;
  const key = local && sessionId ? JSON.stringify([sessionId, projectPath]) : "";
  const latest = useRef({ key, host });
  useLayoutEffect(() => { latest.current = { key, host }; }, [key, host]);
  const [snapshots, setSnapshots] = useState(new Map<string, Snapshot>());
  const [selection, setSelection] = useState(new Map<string, string>());
  const [pending, setPending] = useState<Action[]>([]);
  const [failure, setFailure] = useState<{ key: string; id: string; message: string }>();
  const mutations = useRef(new Set<string>());
  const requestId = useRef(0);
  const snapshot = snapshots.get(key) ?? empty;

  const refresh = useCallback(async (target: string, scope: string, isLive: () => boolean = () => true) => {
    const request = ++requestId.current;
    try {
      const next = await latest.current.host.request(client => client.plugin(projectWidgetContract).list({ sessionId: target }));
      if (isLive() && request === requestId.current && latest.current.key === scope && latest.current.host.connected)
        setSnapshots(previous => new Map(previous).set(scope, next));
    } catch { /* A failed poll is not an authoritative empty list. */ }
  }, []);

  useEffect(() => {
    if (!sessionId || !connected) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh(sessionId!, key, () => live);
      if (live) timer = setTimeout(() => { void poll(); }, 1000);
    }
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [sessionId, connected, key, refresh]);

  async function act(id: string, method: Action["method"]) {
    if (!key || !sessionId || latest.current.key !== key || !latest.current.host.connected) return;
    const token = JSON.stringify([key, id]);
    if (mutations.current.has(token)) return;
    mutations.current.add(token);
    const action = { key, id, method };
    setPending(previous => [...previous, action]);
    setFailure(undefined);
    try {
      const accepted = await latest.current.host.request(client => client.plugin(projectWidgetContract)[method]({ sessionId, id }));
      if (!accepted && latest.current.key === key)
        setFailure({ key, id, message: method === "start" ? "Could not start the app. Check its launch setup or stop it before retrying." : "Could not stop the app." });
    } catch {
      if (latest.current.key === key) setFailure({ key, id, message: "Could not reach the Project Widgets service." });
    } finally {
      if (latest.current.key === key) await refresh(sessionId, key);
      mutations.current.delete(token);
      setPending(previous => previous.filter(item => item !== action));
    }
  }

  const selectedId = selection.get(key) ?? null;
  const widget = snapshot.widgets.find(item => item.id === selectedId);
  const operation = pending.find(item => item.key === key && item.id === selectedId);
  const error = failure?.key === key && failure.id === selectedId ? failure.message : undefined;
  const tabs: PluginSidePanelTabs = {
    tabs: snapshot.error ? [{ id: configTab, label: "Project Widgets" }] : snapshot.widgets.map(({ id, name, status }) => ({
      id, label: name, manualActivation: true, indicator: indicators[status],
    })),
    activeId: widget || selectedId === configTab && snapshot.error ? selectedId : null,
    select(id) {
      setSelection(previous => {
        const next = new Map(previous);
        if (id) next.set(key, id); else next.delete(key);
        return next;
      });
      const item = snapshot.widgets.find(item => item.id === id);
      if (item?.status === "stopped") void act(item.id, "start");
    },
  };
  return {
    key, tabs, widget, connected, operation: operation?.method, error, configError: snapshot.error,
    start: () => { if (widget) void act(widget.id, "start"); },
    stop: () => { if (widget) void act(widget.id, "stop"); },
    async details(id: string): Promise<ProjectWidgetDetails | null> {
      if (!key || !sessionId || key !== latest.current.key || !latest.current.host.connected) return null;
      return latest.current.host.request(client => client.plugin(projectWidgetContract).details({ sessionId, id }));
    },
  };
}

const ProjectWidgetsContext = createContext<ReturnType<typeof useProjectWidgetStore> | null>(null);

export function ProjectWidgetsProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const widgets = useProjectWidgetStore({ host });
  return <ProjectWidgetsContext.Provider value={widgets}>{children}</ProjectWidgetsContext.Provider>;
}

export function useProjectWidgets() {
  const context = useContext(ProjectWidgetsContext);
  if (!context) throw new Error("Project Widgets requires its plugin provider");
  return context;
}

export function useProjectWidgetTabs() { return useProjectWidgets().tabs; }
