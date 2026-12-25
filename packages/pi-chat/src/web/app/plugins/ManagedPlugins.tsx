import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { browserPluginPreferences, createBrowserPluginManager, type BrowserPluginEntry, type BrowserPluginSnapshot, type PluginSnapshot } from "./browser-plugin-manager.js";
import { PluginProvider, usePluginDraftIds } from "./PluginProvider.js";

type Operation = "enable" | "disable" | "restart" | "rebuild";
export interface PluginManagementValue extends BrowserPluginSnapshot {
  busy: boolean;
  scanning: boolean;
  rebuilding?: string;
  error?: string;
  enable(id: string, enabled: boolean): void;
  reload(id: string, rebuild?: boolean, applySettings?: () => Promise<void>): void;
  rescan?: () => void;
  notice?: string;
}
const empty: PluginManagementValue = { plugins: [], loaded: [], connected: false, busy: false, scanning: false, enable: () => {}, reload: () => {} };
const ManagementContext = createContext<PluginManagementValue>(empty);
export const usePluginManagement = () => useContext(ManagementContext);

interface ManagedPluginsProps {
  catalog: readonly BrowserPluginEntry[];
  host: PluginUIHost;
  endpoint: string;
  connect(listener: (snapshot: PluginSnapshot, connected: boolean, canRescan: boolean) => void): Promise<() => void>;
  operate(id: string, operation: Operation): Promise<PluginSnapshot>;
  rescan(): Promise<PluginSnapshot>;
  rollback?(id: string, token: string): Promise<PluginSnapshot>;
  onDraftPresence?(present: boolean): void;
  children: ReactNode;
}

/** Management remains outside optional roots so it works with every plugin disabled. */
export function ManagedPlugins({ catalog, host, endpoint, connect, operate, rescan, rollback, onDraftPresence, children }: ManagedPluginsProps) {
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [rebuilding, setRebuilding] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [canRescan, setCanRescan] = useState(false);
  const { manager, warning } = useMemo(() => {
    const attempted = new Set<string>();
    const options = { acceptsWebBuilds: !!rollback, onWebBuildFailure: (id: string, token: string) => {
      if (!rollback || attempted.has(token)) return;
      attempted.add(token);
      void rollback(id, token).then(snapshot => {
        manager.applyOperation(snapshot);
        void manager.reconcile();
        setNotice(undefined);
        setError("The rebuilt browser plugin could not start. The previous build was restored. Check the browser console before rebuilding again.");
      }, () => {
        setNotice(undefined);
        setError("The rebuilt browser plugin could not start. Verify the current plugin status and check the server logs before retrying.");
      });
    } };
    function create(preferences: Parameters<typeof createBrowserPluginManager>[1]) {
      return createBrowserPluginManager(catalog, preferences, options);
    }
    let manager: ReturnType<typeof createBrowserPluginManager>;
    try {
      manager = create(browserPluginPreferences(endpoint, window.localStorage));
      return { manager, warning: undefined };
    }
    catch {
      // Preserve corrupt/inaccessible storage and report it without crashing Settings.
      const warning = "Browser plugin preferences are unavailable. Repair browser storage before changing them.";
      manager = create({ read: () => ({}), write: () => { throw new Error(warning); } });
      return { manager, warning };
    }
  }, [catalog, endpoint, rollback]);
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
    void connect((value, connected, available) => {
      if (!alive) return;
      setCanRescan(available);
      manager.setServer(value, connected);
      void manager.reconcile();
    }).then(stop => { if (alive) disconnect = stop; else stop(); }, failure => {
      if (alive) setError(failure instanceof Error ? failure.message : "Could not read plugin status.");
    });
    return () => { alive = false; disconnect?.(); };
  }, [manager, connect, host.connected]);
  const execute = useCallback((action: () => Promise<void>, scan = false, buildId?: string) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setScanning(scan);
    setRebuilding(buildId);
    setError(undefined);
    setNotice(undefined);
    void action().catch(failure => setError(failure instanceof Error ? failure.message : "Plugin operation failed.")).finally(() => {
      working.current = false; setBusy(false); setScanning(false); setRebuilding(undefined);
    });
  }, []);
  const change = useCallback((id: string, operation: Operation, applySettings?: () => Promise<void>) => execute(async () => {
    const entry = manager.snapshot().plugins.find(plugin => plugin.id === id);
    if (!entry) throw new Error("Unknown plugin.");
    const rebuilding = operation === "rebuild";
    if (rebuilding && !entry.rebuildable) throw new Error("This plugin cannot be rebuilt.");
    if (operation !== "enable") manager.assertMutable(id);
    if (entry.host) {
      if (!manager.snapshot().connected) throw new Error("Server disconnected.");
      if (applySettings) await applySettings();
      else manager.applyOperation(await operate(id, operation));
      await manager.reconcile();
    } else if (operation === "restart") await manager.restart(id);
    else await manager.setEnabled(id, operation === "enable");
    if ((operation === "restart" || rebuilding) && manager.snapshot().plugins.find(plugin => plugin.id === id)?.status === "active")
      setNotice(`${entry.name} ${rebuilding ? "rebuilt and reloaded" : "reloaded"}.`);
  }, false, operation === "rebuild" ? id : undefined), [execute, manager, operate]);
  const scan = useCallback(() => execute(async () => {
    if (!manager.snapshot().connected) throw new Error("Server disconnected.");
    manager.applyOperation(await rescan());
  }, true), [execute, manager, rescan]);
  const onPluginError = useCallback((id: string) => manager.renderFailed(id), [manager]);
  const value = useMemo<PluginManagementValue>(() => ({
    ...snapshot, busy, scanning, rebuilding, error, notice, rescan: canRescan ? scan : undefined,
    enable: (id, enabled) => change(id, enabled ? "enable" : "disable"), reload: (id, rebuild, applySettings) => change(id, rebuild ? "rebuild" : "restart", applySettings),
  }), [snapshot, busy, scanning, rebuilding, error, notice, canRescan, scan, change]);
  return <ManagementContext.Provider value={value}>
    <PluginProvider plugins={snapshot.loaded} host={host} onPluginError={onPluginError}>
      <DraftReporter manager={manager} onDraftPresence={onDraftPresence} />
      {children}
    </PluginProvider>
  </ManagementContext.Provider>;
}

function DraftReporter({ manager, onDraftPresence }: { manager: ReturnType<typeof createBrowserPluginManager>; onDraftPresence?(present: boolean): void }) {
  const drafts = usePluginDraftIds();
  useLayoutEffect(() => { manager.setDrafts(drafts); onDraftPresence?.(drafts.length > 0); }, [manager, drafts, onDraftPresence]);
  return null;
}
