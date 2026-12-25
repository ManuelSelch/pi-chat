import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { previewContract } from "../../contract.js";
import { previewUrl } from "../../domain/preview-url.js";
import { close, emptySession, reconcile, remove, show, updatePreview, type SessionPreviews } from "./preview-state.js";

const pollInterval = 1000;

function useBrowserStore(host: PluginUIHost) {
  const { activeSessionId: sessionId, connected, serverEndpoint } = host;
  // Managed preview addresses are loopback on the execution host, not the browser.
  const managedPreviews = !serverEndpoint || new URL(serverEndpoint).host === window.location.host;
  const latest = useRef(host);
  useLayoutEffect(() => { latest.current = host; }, [host]);
  const [sessions, setSessions] = useState(new Map<string, SessionPreviews>());
  const [dialogSession, setDialogSession] = useState<string | null>(null);
  useLayoutEffect(() => () => setDialogSession(null), [sessionId]);
  const instance = useId();
  const sequence = useRef(0);
  const stopRevisions = useRef(new Map<string, number>());
  const stopping = useRef(new Set<string>());
  const update = useCallback((target: string, change: (state: SessionPreviews) => SessionPreviews) => {
    setSessions(current => {
      const previous = current.get(target) ?? emptySession;
      const next = change(previous);
      return previous === next ? current : new Map(current).set(target, next);
    });
  }, []);

  useEffect(() => {
    if (!sessionId || !connected || !managedPreviews) return;
    const target = sessionId;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => live && latest.current.activeSessionId === target && latest.current.connected;
    async function poll() {
      const version = stopRevisions.current.get(target);
      try {
        const snapshot = await latest.current.request(client => client.plugin(previewContract).list({ sessionId: target }));
        if (current() && version === stopRevisions.current.get(target))
          update(target, state => reconcile(state, snapshot, window.location.origin));
      } catch {
        // A failed request is not an authoritative empty list.
      } finally {
        if (current()) timer = setTimeout(() => { void poll(); }, pollInterval);
      }
    }
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [sessionId, connected, managedPreviews, update]);

  const state = sessionId ? sessions.get(sessionId) ?? emptySession : emptySession;
  const change = (apply: (current: SessionPreviews) => SessionPreviews) => {
    if (!sessionId || latest.current.activeSessionId !== sessionId) return false;
    update(sessionId, apply);
    return true;
  };
  const openUrl = useCallback((target: string, input: string, origin: string) => {
    if (target !== latest.current.activeSessionId) return false;
    const url = previewUrl(input, origin);
    const token = `local:${instance}:${++sequence.current}`;
    update(target, current => {
      const existing = [...current.previews.values()].find(preview => preview.url === url);
      if (existing) return show(current, existing.id, token);
      const id = `manual:${token}`;
      const preview = { id, url, name: new URL(url).host, managedId: null, revision: 0 };
      return show({ ...current, previews: new Map(current.previews).set(id, preview) }, id, token);
    });
    return true;
  }, [instance, update]);

  async function stop(id: string) {
    const managedId = state.previews.get(id)?.managedId;
    if (!sessionId || managedId == null || latest.current.activeSessionId !== sessionId || !latest.current.connected) return;
    const key = JSON.stringify([sessionId, id]);
    if (stopping.current.has(key)) return;
    stopping.current.add(key);
    update(sessionId, current => updatePreview(current, id, preview => ({ ...preview, stopStatus: "loading" })));
    try {
      if (await latest.current.request(client => client.plugin(previewContract).stop({ sessionId, id: managedId }))) {
        stopRevisions.current.set(sessionId, (stopRevisions.current.get(sessionId) ?? 0) + 1);
        update(sessionId, current => remove(current, id));
        return;
      }
    } catch { /* Leave the preview available and allow retry. */ }
    finally { stopping.current.delete(key); }
    update(sessionId, current => updatePreview(current, id, preview => ({ ...preview, stopStatus: "error" })));
  }

  return {
    host, sessionId, state, dialogOpen: !!sessionId && dialogSession === sessionId, openUrl,
    openDialog: () => { if (latest.current.activeSessionId === sessionId) setDialogSession(sessionId); },
    closeDialog: () => setDialogSession(null),
    launch: (id: string) => change(current => show(current, id)),
    close: (id: string) => change(current => close(current, id)),
    select: (id: string | null) => change(current => current.activeId === id || (id && !current.openIds.includes(id))
      ? current : { ...current, activeId: id, reveal: null }),
    navigate: (id: string, input: string) => {
      const url = previewUrl(input, window.location.origin);
      change(current => updatePreview(current, id, preview => preview.managedId === null
        ? { ...preview, name: new URL(url).host, url, revision: preview.revision + 1 } : preview));
    },
    reload: (id: string) => change(current => updatePreview(current, id, preview => ({ ...preview, revision: preview.revision + 1 }))),
    remove: (id: string) => change(current => current.previews.get(id)?.managedId === null ? remove(current, id) : current),
    stop,
  };
}
const Context = createContext<ReturnType<typeof useBrowserStore> | null>(null);

function BrowserSessionProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const value = useBrowserStore(host);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function BrowserProvider(props: PluginUIProviderProps<ReactNode>) {
  return <BrowserSessionProvider key={props.host.serverEndpoint} {...props}/>;
}

export function useBrowser() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing browser provider");
  return value;
}
