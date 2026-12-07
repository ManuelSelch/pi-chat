import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { browserPluginPreferences, createBrowserPluginManager, type BrowserPluginEntry, type BrowserPluginSnapshot, type PluginSnapshot } from "./browser-plugin-manager.js";
import { PluginProvider, usePluginDraftIds } from "./PluginProvider.js";

type Operation = "enable" | "disable" | "restart";
export interface PluginManagementValue extends BrowserPluginSnapshot {
  busy: boolean;
  error?: string;
  enable(id: string, enabled: boolean): void;
  restart(id: string): void;
}
const empty: PluginManagementValue = { plugins: [], loaded: [], connected: false, busy: false, enable: () => {}, restart: () => {} };
const ManagementContext = createContext<PluginManagementValue>(empty);
export const usePluginManagement = () => useContext(ManagementContext);

interface ManagedPluginsProps {
  catalog: readonly BrowserPluginEntry[];
  host: PluginUIHost;
  endpoint: string;
  connect(listener: (snapshot: PluginSnapshot, connected: boolean) => void): Promise<() => void>;
  operate(id: string, operation: Operation): Promise<PluginSnapshot>;
  children: ReactNode;
}

/** Management remains outside optional roots so it works with every plugin disabled. */
export function ManagedPlugins({ catalog, host, endpoint, connect, operate, children }: ManagedPluginsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { manager, warning } = useMemo(() => {
    try { return { manager: createBrowserPluginManager(catalog, browserPluginPreferences(endpoint, window.localStorage)), warning: undefined }; }
    catch {
      // Preserve corrupt/inaccessible storage and report it without crashing Settings.
      const warning = "Browser plugin preferences are unavailable. Repair browser storage before changing them.";
      return { manager: createBrowserPluginManager(catalog, { read: () => ({}), write: () => { throw new Error(warning); } }), warning };
    }
  }, [catalog, endpoint]);
  useEffect(() => { setError(warning); }, [warning]);
  const snapshot = useSyncExternalStore(manager.subscribe, manager.snapshot, manager.snapshot);
  const working = useRef(false);
  useEffect(() => {
    let alive = true;
    let disconnect: (() => void) | undefined;
    void manager.reconcile();
    if (!host.connected) {
      manager.setConnected(false);
      void manager.reconcile();
      return;
    }
    void connect((value, connected) => {
      if (!alive) return;
      manager.setServer(value, connected);
      void manager.reconcile();
    }).then(stop => { if (alive) disconnect = stop; else stop(); }, failure => {
      if (alive) setError(failure instanceof Error ? failure.message : "Could not read plugin status.");
    });
    return () => { alive = false; disconnect?.(); };
  }, [manager, connect, host.connected]);
  const execute = useCallback((id: string, operation: Operation) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError(undefined);
    void (async () => {
      const entry = catalog.find(plugin => plugin.id === id);
      if (!entry) throw new Error("Unknown plugin.");
      if (operation !== "enable") manager.assertMutable(id);
      if (entry.host) {
        if (!manager.snapshot().connected) throw new Error("Server disconnected.");
        const next = await operate(id, operation);
        manager.setServer(next, true);
        await manager.reconcile();
      } else if (operation === "restart") await manager.restart(id);
      else await manager.setEnabled(id, operation === "enable");
    })().catch(failure => setError(failure instanceof Error ? failure.message : "Plugin operation failed.")).finally(() => {
      working.current = false; setBusy(false);
    });
  }, [catalog, manager, operate]);
  const onPluginError = useCallback((id: string) => manager.renderFailed(id), [manager]);
  const value = useMemo<PluginManagementValue>(() => ({ ...snapshot, busy, error, enable: (id, enabled) => execute(id, enabled ? "enable" : "disable"), restart: id => execute(id, "restart") }), [snapshot, busy, error, execute]);
  return <ManagementContext.Provider value={value}>
    <PluginProvider plugins={snapshot.loaded} host={host} onPluginError={onPluginError}>
      <DraftReporter manager={manager}/>
      {children}
    </PluginProvider>
  </ManagementContext.Provider>;
}

function DraftReporter({ manager }: { manager: ReturnType<typeof createBrowserPluginManager> }) {
  const drafts = usePluginDraftIds();
  useLayoutEffect(() => { manager.setDrafts(drafts); }, [manager, drafts]);
  return null;
}
