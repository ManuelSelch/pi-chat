import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppState } from "../../../../app/stores/app-state.js";
import { hasSavedSession, historyRows, reconcileLater, type LaterEntry } from "../utils/inbox-model.js";
import { loadLater, saveLater } from "../lib/later-storage.js";
import { sameSessionPath } from "../../utils/session-projection.js";

interface InboxOperations {
  close(id: string): Promise<void>;
  open(path: string): Promise<string>;
  archive(path: string, archived: boolean): Promise<void>;
  focus(id: string): void;
}
const errorText = (cause: unknown) => cause && typeof cause === "object" && "message" in cause ? String(cause.message) : String(cause);
const unknownOutcome = (cause: unknown) => cause !== null && typeof cause === "object" && "outcome" in cause && cause.outcome === "unknown";

/** Browser membership only. PiClient remains the authoritative runtime owner. */
export function useInboxLifecycle(app: Pick<AppState, "connection" | "tabsKnown" | "catalogueKnown" | "tabs" | "catalogue" | "closingRuntimePaths">, endpoint: string, operations: InboxOperations) {
  const [initial] = useState(() => {
    try { return { entries: loadLater(endpoint), error: undefined as string | undefined, readable: true }; }
    catch (cause) { return { entries: [] as LaterEntry[], error: errorText(cause), readable: false }; }
  });
  const [entries, setEntries] = useState(initial.entries);
  const entriesRef = useRef(entries);
  const [error, setError] = useState(initial.error);
  const [pending, setPending] = useState(false);
  const [archivingPaths, setArchivingPaths] = useState<string[]>([]);
  const locked = useRef(false);
  const uncertain = useRef(false);
  const waitForTabs = useRef<AppState["tabs"] | undefined>(undefined);
  const latest = useRef({ app, operations });
  latest.current = { app, operations };

  const persist = useCallback((next: LaterEntry[]) => {
    if (!initial.readable) throw new Error(initial.error);
    saveLater(endpoint, next);
    entriesRef.current = next;
    setEntries(next);
  }, [initial, endpoint]);
  // Do not reconcile a command against inventory from before its result. New
  // authoritative inventory/catalogue/connection updates resolve uncertainty.
  useEffect(() => {
    if (app.connection !== "open" || !app.tabsKnown || !app.catalogueKnown || locked.current || !initial.readable) return;
    if (waitForTabs.current === app.tabs) return;
    waitForTabs.current = undefined;
    uncertain.current = false;
    const closing = new Set(app.closingRuntimePaths);
    const next = reconcileLater(entriesRef.current, app.tabs, app.catalogue, closing);
    if (JSON.stringify(next) === JSON.stringify(entriesRef.current)) return;
    try { persist(next); uncertain.current = false; }
    catch (cause) { setError(errorText(cause)); }
  }, [app.closingRuntimePaths, app.tabs, app.catalogue, app.connection, app.tabsKnown, app.catalogueKnown, pending, initial.readable, persist]);

  useEffect(() => {
    setArchivingPaths(paths => paths.filter(path => hasSavedSession(app.catalogue, path) || app.tabs.some(tab => sameSessionPath(tab.sessionPath, path))));
  }, [app.catalogue, app.tabs]);

  const run = useCallback(async (operation: () => Promise<void>) => {
    if (locked.current || uncertain.current || latest.current.app.connection !== "open") return;
    locked.current = true; setPending(true); setError(undefined);
    try { await operation(); }
    catch (cause) {
      setError(unknownOutcome(cause) ? `${errorText(cause)} The server outcome is unknown; reload to reconcile. No retry was sent.` : errorText(cause));
    }
    finally { locked.current = false; setPending(false); }
  }, []);

  const select = useCallback((path: string) => run(async () => {
    const tab = latest.current.app.tabs.find(tab => sameSessionPath(tab.sessionPath, path));
    if (tab) { latest.current.operations.focus(tab.sessionId); return; }
    if (!hasSavedSession(latest.current.app.catalogue, path)) return;
    const id = await latest.current.operations.open(path);
    latest.current.operations.focus(id);
  }), [run]);

  const park = useCallback((target: string) => run(async () => {
    const tab = latest.current.app.tabs.find(tab => tab.sessionId === target || sameSessionPath(tab.sessionPath, target));
    const path = tab?.sessionPath ?? target;
    if ((tab && tab.status !== "idle") || !hasSavedSession(latest.current.app.catalogue, path)) return;
    if (!tab) {
      persist([...entriesRef.current.filter(entry => !sameSessionPath(entry.path, path)), { path, phase: "parked" }]);
      return;
    }
    const previous = entriesRef.current;
    persist([...previous.filter(entry => !sameSessionPath(entry.path, path)), { path, phase: "parking" }]);
    waitForTabs.current = latest.current.app.tabs;
    try { await latest.current.operations.close(tab.sessionId); }
    catch (cause) {
      if (unknownOutcome(cause)) uncertain.current = true;
      else { waitForTabs.current = undefined; persist(previous); }
      throw cause;
    }
    // If this write fails, the persisted pending intent is still recoverable.
    persist(entriesRef.current.map(entry => sameSessionPath(entry.path, path) ? { path, phase: "parked" } : entry));
  }), [run, persist]);

  const resume = useCallback((path: string) => run(async () => {
    if (!entriesRef.current.some(entry => sameSessionPath(entry.path, path))) return;
    const id = await latest.current.operations.open(path);
    persist(entriesRef.current.filter(entry => !sameSessionPath(entry.path, path)));
    latest.current.operations.focus(id);
  }), [run, persist]);

  const archive = useCallback((path: string, withOption?: () => Promise<{ warning?: string }>) => run(async () => {
    const tab = latest.current.app.tabs.find(tab => sameSessionPath(tab.sessionPath, path));
    if (tab && tab.status !== "idle") return;
    setArchivingPaths(paths => [...paths, path]);
    try {
      if (withOption) {
        const { warning } = await withOption();
        if (warning) setError(warning);
      } else await latest.current.operations.archive(path, true);
    }
    catch (cause) {
      setArchivingPaths(paths => paths.filter(item => !sameSessionPath(item, path)));
      throw cause;
    }
    persist(entriesRef.current.filter(entry => !sameSessionPath(entry.path, path)));
  }), [run, persist]);

  const later = useMemo(() => {
    const saved = new Set(entries.map(entry => entry.path));
    return historyRows(app.catalogue, app.tabs).filter(row => saved.has(row.path));
  }, [entries, app.catalogue, app.tabs]);
  const busy = pending || uncertain.current || entries.some(entry => entry.phase === "parking" && app.closingRuntimePaths.some(path => sameSessionPath(path, entry.path)));
  return useMemo(() => ({
    later, archivingPaths,
    pending: busy, error,
    select, park, resume, archive, dismissError: () => setError(undefined),
  }), [later, archivingPaths, busy, error, select, park, resume, archive]);
}
