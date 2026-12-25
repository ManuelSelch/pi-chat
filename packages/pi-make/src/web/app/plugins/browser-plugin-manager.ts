import type { LoadedPluginUI } from "./load-plugin-ui.js";

export type PluginStatus = "disabled" | "starting" | "active" | "stopping" | "failed";
export interface PluginRecord {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  status: PluginStatus;
  generation: number;
  rebuildable?: true;
  webBuild?: string;
  error?: string;
  blockedBy?: readonly string[];
}
export interface PluginSnapshot { revision: number; plugins: readonly PluginRecord[] }
export interface ManagedPluginUI extends LoadedPluginUI { active: boolean; generation: number }
export interface BrowserPluginEntry {
  id: string;
  name: string;
  description: string;
  defaultEnabled: boolean;
  host: boolean;
  web: boolean;
  load?: (webBuild?: string) => Promise<LoadedPluginUI>;
}
export interface PluginPreferences {
  read(): Record<string, boolean>;
  write(value: Record<string, boolean>): void;
}
export interface BrowserPluginSnapshot {
  plugins: readonly (PluginRecord & { host: boolean; blocker?: string })[];
  loaded: readonly ManagedPluginUI[];
  connected: boolean;
}

/** Catalog metadata survives disabling; only activations own loaded contributions. */
export function createBrowserPluginManager(catalog: readonly BrowserPluginEntry[], preferences: PluginPreferences, options: {
  acceptsWebBuilds?: boolean;
  onWebBuildFailure?(id: string, token: string): void;
} = {}) {
  let desired = preferences.read();
  let connected = false;
  let server: PluginSnapshot = { revision: 0, plugins: [] };
  let drafts = new Set<string>();
  const loaded = new Map<string, ManagedPluginUI>();
  const hostVersions = new Map<string, Pick<PluginRecord, "generation" | "webBuild">>();
  const states = new Map<string, { status: PluginStatus; generation: number; error?: string }>();
  const listeners = new Set<() => void>();
  let queue = Promise.resolve();
  let disposed = false;
  const localEnabled = (entry: BrowserPluginEntry) => desired[entry.id] ?? entry.defaultEnabled;
  const remote = (id: string) => server.plugins.find(item => item.id === id);
  const remoteOnly = () => server.plugins.filter(plugin => !catalog.some(entry => entry.id === plugin.id));
  function matchingBuild(id: string) { return hostVersions.get(id)?.webBuild === remote(id)?.webBuild; }
  function failedWebBuild(id: string) {
    const token = hostVersions.get(id)?.webBuild;
    if (connected && token && matchingBuild(id) && options.acceptsWebBuilds) options.onWebBuildFailure?.(id, token);
  }
  function build(): BrowserPluginSnapshot {
    return {
      connected,
      loaded: catalog.flatMap(entry => {
        const plugin = loaded.get(entry.id);
        if (!plugin) return [];
        return [entry.host && (!matchingBuild(entry.id) || remote(entry.id)?.status !== "active") ? { ...plugin, active: false } : plugin];
      }),
      plugins: [...remoteOnly().map(plugin => ({
        ...plugin, host: true,
        ...(plugin.blockedBy?.length ? { blocker: `Required by ${plugin.blockedBy.join(", ")}. Disable it first.` } : {}),
      })), ...catalog.map(entry => {
        const host = entry.host ? remote(entry.id) : undefined;
        const local = states.get(entry.id);
        const enabled = entry.host ? host?.enabled ?? entry.defaultEnabled : localEnabled(entry);
        const status = entry.host && (!connected || !host || host.status !== "active") ? host?.status ?? "disabled" : local?.status ?? (entry.web ? "disabled" : host?.status ?? "disabled");
        return {
          id: entry.id, name: entry.name, description: entry.description, host: entry.host,
          enabled, status, generation: host?.generation ?? local?.generation ?? 0,
          ...(host?.rebuildable && (!entry.web || options.acceptsWebBuilds) ? { rebuildable: host.rebuildable } : {}),
          ...(local?.error || host?.error ? { error: local?.error ?? host?.error } : {}),
          ...(drafts.has(entry.id) ? { blocker: "Send or discard unsent work before disabling or restarting." } : host?.blockedBy?.length ? { blocker: `Required by ${host.blockedBy.join(", ")}. Disable it first.` } : {}),
        };
      })],
    };
  }
  let snapshot = build();
  function publish() {
    if (disposed) return;
    snapshot = build();
    for (const listener of [...listeners]) listener();
  }
  function entryFor(id: string) {
    const entry = catalog.find(item => item.id === id);
    if (!entry) throw new Error("Unknown plugin.");
    return entry;
  }
  function assertMutable(id: string) {
    if (!snapshot.plugins.some(entry => entry.id === id)) throw new Error("Unknown plugin.");
    if (drafts.has(id)) throw new Error("Send or discard unsent work before disabling or restarting.");
    const dependents = remote(id)?.blockedBy;
    if (dependents?.length) throw new Error(`Required by ${dependents.join(", ")}. Disable it first.`);
  }
  function run(action: () => Promise<void>): Promise<void> {
    const next = queue.then(async () => { if (!disposed) await action(); });
    queue = next.catch(() => {});
    return next;
  }
  async function activate(entry: BrowserPluginEntry) {
    if (!entry.load) return;
    const generation = (states.get(entry.id)?.generation ?? 0) + 1;
    const host = entry.host ? remote(entry.id) : undefined;
    if (host) hostVersions.set(entry.id, { generation: host.generation, webBuild: host.webBuild });
    states.set(entry.id, { status: "starting", generation });
    publish();
    try {
      if (host?.webBuild && !options.acceptsWebBuilds) throw new Error("Open this server’s own web app to use the rebuilt browser plugin.");
      const plugin = await entry.load(host?.webBuild);
      if (disposed) return;
      loaded.set(entry.id, { ...plugin, active: true, generation });
      states.set(entry.id, { status: "active", generation });
    } catch (failure) {
      if (host?.webBuild && options.acceptsWebBuilds) console.error(`Could not load rebuilt browser plugin ${entry.id}.`, failure);
      const error = host?.webBuild ? options.acceptsWebBuilds ? "Could not load the rebuilt plugin. Check the browser console."
        : "Open this server’s own web app to use the rebuilt plugin." : "Could not load plugin. Retry to start it again.";
      states.set(entry.id, { status: "failed", generation, error });
      failedWebBuild(entry.id);
    }
    publish();
  }
  async function reconcileNow() {
    for (const entry of catalog) {
      if (!entry.web) continue;
      const host = entry.host ? remote(entry.id) : undefined;
      const available = entry.host ? host?.status === "active" && host.enabled : localEnabled(entry);
      const current = loaded.get(entry.id);
      // A transport disconnect is not a host stop. Preserve mounted views and drafts;
      // their host.connected projection disables remote interactions until recovery.
      if (entry.host && !connected && !current) continue;
      if (!available) {
        if (current && entry.host) loaded.set(entry.id, { ...current, active: false });
        else loaded.delete(entry.id);
        if (states.get(entry.id)?.status !== "failed") states.set(entry.id, { status: "disabled", generation: states.get(entry.id)?.generation ?? 0 });
        continue;
      }
      if (entry.host && hostVersions.get(entry.id)?.generation !== host?.generation && !drafts.has(entry.id)) {
        loaded.delete(entry.id);
        await activate(entry);
      } else if (current && states.get(entry.id)?.status !== "failed") {
        loaded.set(entry.id, { ...current, active: true });
        states.set(entry.id, { status: "active", generation: current.generation });
      } else if (!current && states.get(entry.id)?.status !== "failed") await activate(entry);
    }
    publish();
  }
  return {
    snapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setServer(next: PluginSnapshot, isConnected: boolean) { server = next; connected = isConnected; publish(); },
    applyOperation(next: PluginSnapshot) { if (next.revision > server.revision) { server = next; publish(); } },
    setConnected(value: boolean) { connected = value; publish(); },
    setDrafts(ids: readonly string[]) {
      const next = new Set(ids);
      if (next.size === drafts.size && [...next].every(id => drafts.has(id))) return;
      drafts = next; publish();
      void run(reconcileNow);
    },
    assertMutable,
    reconcile: () => run(reconcileNow),
    setEnabled(id: string, enabled: boolean) {
      return run(async () => {
        const entry = entryFor(id);
        if (entry.host) throw new Error("Host plugin preferences belong to the server.");
        if (!enabled) assertMutable(id);
        const next = { ...desired, [id]: enabled };
        preferences.write(next);
        desired = next;
        if (enabled && states.get(id)?.status === "failed") states.delete(id);
        await reconcileNow();
      });
    },
    restart(id: string) {
      return run(async () => {
        const entry = entryFor(id);
        assertMutable(id);
        loaded.delete(id);
        // Retain the counter so stale component state cannot survive a restart.
        states.set(id, { status: "disabled", generation: states.get(id)?.generation ?? 0 });
        if (entry.web) await activate(entry);
      });
    },
    renderFailed(id: string) {
      const state = states.get(id);
      states.set(id, { status: "failed", generation: state?.generation ?? 0, error: "Plugin UI failed. Retry to start it again." });
      const current = loaded.get(id);
      if (current) loaded.set(id, { ...current, active: false });
      failedWebBuild(id);
      publish();
    },
    dispose() { disposed = true; listeners.clear(); loaded.clear(); },
  };
}

/** Endpoint-scoped browser-only preferences; no server or session settings. */
export function browserPluginPreferences(endpoint: string, storage: Pick<Storage, "getItem" | "setItem">): PluginPreferences {
  const key = `pi-chat:plugins:${endpoint}`;
  return {
    read() {
      const raw = storage.getItem(key);
      if (!raw) return {};
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== "object" || Array.isArray(value) || Object.values(value).some(item => typeof item !== "boolean")) throw new Error("Invalid browser plugin preferences.");
      return value as Record<string, boolean>;
    },
    write: value => storage.setItem(key, JSON.stringify(value)),
  };
}
