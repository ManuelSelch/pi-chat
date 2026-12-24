import { definePlugin, type HostPluginContext, type Plugin, type PluginCleanup, type RemoteContract, type RemoteContractClient } from "@manuelselch/pi-sdk/plugins";
import { createContractClient, createProvider, type Provider } from "./router.js";

export interface PluginMetadata { id: string; name: string; description: string; defaultEnabled: boolean }
export class PluginDependencyError extends Error {}
export class PluginReloadError extends Error {
  constructor(active: boolean, cause: unknown, phase: "build" | "load" | "activate" | "restore" = "load") {
    const message = phase === "build" ? "Could not rebuild the plugin. Check the server logs."
      : phase === "activate" ? "Could not activate the new build. Fix plugin setup before retrying."
      : phase === "restore" ? "Could not restore the previous plugin. Restart the server before retrying."
      : active ? "Could not load the new build." : "Could not load the plugin build.";
    super(active ? `${message} The previous build ${phase === "activate" ? "was restored" : "is still active"}.` : message, { cause });
  }
}

export interface ManagedPlugin {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  status: "disabled" | "starting" | "active" | "stopping" | "failed";
  generation: number;
  error?: string;
  blockedBy?: string[];
}
export interface PluginSnapshot { revision: number; plugins: readonly ManagedPlugin[] }
export interface PluginManagerOptions {
  desired?: Record<string, boolean>;
  persist?: (desired: Record<string, boolean>) => Promise<void>;
  metadata?: readonly PluginMetadata[];
  /** Resolve declarations independently of catalog discovery; failures belong to the plugin. */
  load?: (id: string, fresh?: boolean) => Promise<Plugin>;
  buildFor?: (id: string) => (() => Promise<void>) | undefined;
}
interface PluginReloadCandidate {
  build?(): Promise<void>;
  load(): Promise<Plugin>;
  applied(): void;
}
export interface PluginManager {
  start(): Promise<void>;
  list(): readonly ManagedPlugin[];
  snapshot(): PluginSnapshot;
  enable(id: string): Promise<void>;
  disable(id: string): Promise<void>;
  restart(id: string, rebuild?: boolean, replacement?: PluginReloadCandidate): Promise<void>;
  register(entries: readonly PluginMetadata[]): Promise<void>;
  subscribe(listener: () => void): () => void;
  dispose(): Promise<void>;
  client<C extends RemoteContract>(contract: C): RemoteContractClient<C>;
}
interface Activation { controller: AbortController; cleanups: PluginCleanup[]; providers: Map<string, Provider> }
interface RecordEntry { plugin: Plugin; view: ManagedPlugin; activation?: Activation; poison?: AggregateError }

/** Serialized host activations with independently owned resources and atomic publication. */
export function createPluginManager(definitions: readonly Plugin[], options: PluginManagerOptions = {}): PluginManager {
  const records = new Map<string, RecordEntry>();
  const metadata = new Map(options.metadata?.map(item => [item.id, item]));
  let desired = { ...options.desired };
  const explicitDisabled = new Set(Object.keys(desired).filter(id => !desired[id]));
  for (const definition of definitions) {
    const plugin = definePlugin(definition);
    if (records.has(plugin.id)) throw new Error(`Duplicate plugin: ${plugin.id}`);
    const info = metadata.get(plugin.id);
    desired[plugin.id] ??= info?.defaultEnabled ?? true;
    records.set(plugin.id, { plugin, view: { id: plugin.id, name: info?.name ?? plugin.id, description: info?.description ?? "", enabled: desired[plugin.id]!, status: "disabled", generation: 0 } });
  }
  const providers = new Map<string, Provider>();
  const activationOrder = new Set<RecordEntry>();
  const reserved = new Set<RecordEntry>();
  const listeners = new Set<() => void>();
  let revision = 0;
  let queue = Promise.resolve();
  let acceptance = Promise.resolve();
  let accepting = 0;
  let starting: Promise<void> | undefined;
  let disposing: Promise<void> | undefined;
  let closed = false;
  function emit() {
    revision++;
    for (const listener of listeners) { try { listener(); } catch { /* Observers cannot break lifecycle ownership. */ } }
  }
  function enqueue(operation: () => Promise<void>): Promise<void> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }
  function get(id: string): RecordEntry {
    const record = records.get(id);
    if (!record) throw new Error(`Unknown plugin: ${id}`);
    return record;
  }
  function dependencies(record: RecordEntry): RecordEntry[] {
    return (record.plugin.requires ?? []).map(required => {
      const candidates = [...records.values()].filter(item => item.plugin.host && item.plugin.provides?.some(contract => contract.id === required.id));
      if (candidates.length > 1) throw new Error(`Duplicate provider: ${required.id}`);
      const candidate = candidates[0];
      if (!candidate || !candidate.plugin.provides?.some(contract => contract.id === required.id && contract.version === required.version))
        throw new Error(`Required contract unavailable: ${required.id} version ${required.version} for ${record.plugin.id}`);
      return candidate;
    });
  }
  function validate(record: RecordEntry, next: Record<string, boolean>, path = new Set<string>()): void {
    if (path.has(record.plugin.id)) throw new Error(`Plugin dependency cycle: ${record.plugin.id}`);
    if (record.poison) throw record.poison;
    const branch = new Set(path).add(record.plugin.id);
    for (const dependency of dependencies(record)) {
      if (!next[dependency.plugin.id]) throw new PluginDependencyError(`Required plugin disabled: ${dependency.plugin.id}`);
      validate(dependency, next, branch);
    }
    for (const contract of record.plugin.provides ?? []) {
      if ([...records.values()].some(other => other.plugin.id !== record.plugin.id && next[other.plugin.id] && other.plugin.host && other.plugin.provides?.some(item => item.id === contract.id)))
        throw new Error(`Duplicate provider: ${contract.id}`);
    }
  }
  function withdraw(record: RecordEntry): void {
    const activation = record.activation;
    if (!activation) return;
    for (const [id, provider] of activation.providers) if (providers.get(id) === provider) providers.delete(id);
    activation.controller.abort();
    record.view.status = "stopping";
    emit();
  }
  async function cleanup(record: RecordEntry): Promise<void> {
    const activation = record.activation;
    if (!activation) {
      if (record.poison) throw record.poison;
      return;
    }
    withdraw(record);
    const errors: unknown[] = [];
    for (const release of activation.cleanups.splice(0).reverse()) {
      try { await release(); } catch (error) { errors.push(error); }
    }
    record.activation = undefined;
    if (errors.length) record.poison = new AggregateError(errors, `Plugin cleanup failed: ${record.plugin.id}`);
    if (record.poison) throw record.poison;
  }
  async function load(record: RecordEntry, fresh = false, replacement?: PluginReloadCandidate): Promise<Plugin> {
    if (!replacement && !options.load) return record.plugin;
    const plugin = definePlugin(await (replacement ? replacement.load() : options.load!(record.plugin.id, fresh)));
    if (plugin.id !== record.view.id) throw new Error("Plugin catalog identity mismatch.");
    return plugin;
  }
  async function prepare(record: RecordEntry): Promise<void> { record.plugin = await load(record); }
  async function activate(record: RecordEntry, prepared = false, applied?: () => void): Promise<void> {
    if (closed || !desired[record.plugin.id] || record.view.status === "active") return;
    try {
      if (!prepared) await prepare(record);
      if (dependencies(record).some(dependency => reserved.has(dependency))) return;
      validate(record, desired);
      for (const dependency of dependencies(record)) {
        if (dependency.view.status === "failed") throw new Error(`Required plugin unavailable: ${dependency.plugin.id}`);
        await activate(dependency);
        if (dependency.view.status !== "active") throw new Error(`Required plugin unavailable: ${dependency.plugin.id}`);
      }
      if (closed || !desired[record.plugin.id]) return;
      const activation: Activation = { controller: new AbortController(), cleanups: [], providers: new Map() };
      record.activation = activation;
      activationOrder.delete(record);
      activationOrder.add(record);
      record.view.generation++;
      record.view.status = "starting";
      delete record.view.error;
      emit();
      const assertAlive = () => { if (activation.controller.signal.aborted) throw new Error(`Plugin activation ended: ${record.plugin.id}`); };
      const context: HostPluginContext = Object.freeze({
        signal: activation.controller.signal,
        provide(contract, implementation) {
          assertAlive();
          const declared = record.plugin.provides?.find(item => item.id === contract.id && item.version === contract.version);
          if (!declared) throw new Error(`Contract ${contract.id} version ${contract.version} is not declared by ${record.plugin.id}.`);
          if (activation.providers.has(contract.id) || providers.has(contract.id)) throw new Error(`Duplicate provider: ${contract.id}`);
          activation.providers.set(contract.id, createProvider(declared, implementation));
        },
        onCleanup(release) {
          assertAlive();
          if (typeof release !== "function") throw new Error("Plugin cleanup must be a function.");
          activation.cleanups.push(release);
        },
      } satisfies HostPluginContext);
      if (record.plugin.host) {
        const entry = await record.plugin.host(); assertAlive();
        await entry.setup(context); assertAlive();
      }
      for (const contract of record.plugin.provides ?? [])
        if (!activation.providers.has(contract.id)) throw new Error(`Declared contract unavailable: ${contract.id}`);
      for (const [id, provider] of activation.providers) providers.set(id, provider);
      applied?.();
      record.view.status = "active";
      emit();
    } catch (error) {
      let failure = error;
      try { await cleanup(record); } catch (cleanupError) { failure = new AggregateError([error, cleanupError], `Plugin activation and cleanup failed: ${record.plugin.id}`); }
      record.view.status = !record.poison && (!desired[record.plugin.id] || closed) ? "disabled" : "failed";
      // Do not leak loader/handler details (which may contain paths or credentials) into snapshots.
      record.view.error = record.poison ? "Plugin cleanup failed; restart the server before retrying." : "Plugin activation failed.";
      emit();
      if (!closed && desired[record.plugin.id]) throw failure;
    }
  }
  function assertUnblocked(record: RecordEntry) {
    for (const other of records.values()) {
      if (other !== record && (other.view.status === "active" || other.view.status === "starting") && dependencies(other).includes(record))
        throw new PluginDependencyError(`Disable dependent ${other.plugin.id} before stopping or restarting ${record.plugin.id}.`);
    }
  }
  function acceptOperation(accept: () => Promise<void>): Promise<void> {
    const immediate = accepting++ === 0;
    const accepted = immediate ? accept() : acceptance.then(accept);
    acceptance = accepted.catch(() => undefined).finally(() => { accepting--; });
    return accepted;
  }
  function mutate(id: string, operation: "enable" | "disable"): Promise<void> {
    let completion: Promise<void> = Promise.resolve();
    const accepted = acceptOperation(async () => {
      if (closed) throw new Error("Plugin manager is disposed.");
      const record = get(id);
      if (operation !== "enable") assertUnblocked(record);
      if (operation === "enable" && options.load) {
        try { await prepare(record); } catch { /* Persist desired state; activation will expose a safe failed status. */ }
        // Explicit enable may need declarations of dormant candidate providers;
        // this resolves contracts without activating or overriding an explicit disable.
        if (record.plugin.requires?.length) {
          for (const candidate of records.values()) {
            if (candidate === record || candidate.view.status === "active") continue;
            try { await prepare(candidate); } catch { /* Unavailable candidates cannot satisfy a dependency. */ }
          }
        }
      }
      if (operation !== "disable" && record.poison) throw record.poison;
      const next = { ...desired, [id]: operation !== "disable" };
      if (operation !== "disable") {
        const expand = (item: RecordEntry, path = new Set<string>()) => {
          if (path.has(item.plugin.id)) throw new Error(`Plugin dependency cycle: ${item.plugin.id}`);
          for (const dependency of dependencies(item)) {
            if (explicitDisabled.has(dependency.plugin.id)) throw new PluginDependencyError(`Required plugin disabled: ${dependency.plugin.id}`);
            next[dependency.plugin.id] = true;
            expand(dependency, new Set(path).add(item.plugin.id));
          }
        };
        expand(record); validate(record, next);
      }
      if (operation !== "enable") reserved.add(record);
      try {
        if (options.persist && Object.keys(next).some(key => next[key] !== desired[key])) await options.persist({ ...next });
      } catch (error) {
        reserved.delete(record);
        // Startup may have deferred dependents while persistence was pending.
        void enqueue(async () => { for (const item of records.values()) if (item.view.status === "disabled") await activate(item).catch(() => {}); });
        throw error;
      }
      if (closed) throw new Error("Plugin manager is disposed.");
      desired = next;
      if (operation === "disable") explicitDisabled.add(id); else explicitDisabled.delete(id);
      for (const item of records.values()) item.view.enabled = !!desired[item.plugin.id];
      emit();
      if (operation !== "enable") withdraw(record);
      reserved.delete(record);
      completion = enqueue(async () => {
        if (operation !== "enable") {
          try { await cleanup(record); } catch (error) { record.view.status = "failed"; record.view.error = "Plugin cleanup failed; restart the server before retrying."; emit(); throw error; }
          record.view.status = "disabled"; delete record.view.error; emit();
        }
        if (operation !== "disable") await activate(record);
      });
    });
    return accepted.then(() => completion);
  }
  let rebuilding = false;
  function restart(id: string, rebuild = false, replacement?: PluginReloadCandidate): Promise<void> {
    if (rebuild && rebuilding) return Promise.reject(new PluginDependencyError("A plugin rebuild is already in progress."));
    if (rebuild) rebuilding = true;
    // Wait for earlier lifecycle work and keep later mutations behind preflight and swap.
    const result = acceptOperation(() => enqueue(async () => {
      if (closed) throw new Error("Plugin manager is disposed.");
      const record = get(id);
      if (!desired[id]) throw new PluginDependencyError(`Enable ${id} before reloading it.`);
      if (record.poison) throw record.poison;
      assertUnblocked(record);
      if (rebuild) {
        const build = replacement?.build ?? options.buildFor?.(id);
        if (!build) throw new PluginDependencyError(`${id} does not support rebuilding on this server.`);
        try { await build(); }
        catch (error) { throw new PluginReloadError(record.view.status === "active", error, "build"); }
        if (closed) throw new Error("Plugin manager is disposed.");
      }
      let plugin: Plugin;
      try {
        plugin = await load(record, true, replacement);
        const candidate = { ...record, plugin };
        validate(candidate, desired);
        if (dependencies(candidate).some(item => item.view.status !== "active")) throw new Error("Required plugin is not active.");
      } catch (error) { throw new PluginReloadError(record.view.status === "active", error); }
      if (closed) throw new Error("Plugin manager is disposed.");
      const previous = record.view.status === "active" ? record.plugin : undefined;
      try { await cleanup(record); }
      catch (error) {
        record.view.status = "failed";
        record.view.error = "Plugin cleanup failed; restart the server before retrying.";
        emit();
        throw new PluginReloadError(false, error, "restore");
      }
      record.plugin = plugin;
      record.view.status = "disabled";
      try { await activate(record, true, replacement?.applied); }
      catch (error) {
        if (previous && !record.poison && !closed) {
          record.plugin = previous;
          try { await activate(record, true); }
          catch (restoreError) { throw new PluginReloadError(false, new AggregateError([error, restoreError]), "restore"); }
          throw new PluginReloadError(true, error, "activate");
        }
        throw new PluginReloadError(false, error, record.poison ? "restore" : "activate");
      }
      if (replacement && (!record.activation || record.activation.controller.signal.aborted)) throw new Error("Plugin did not activate.");
    }));
    return rebuild ? result.finally(() => { rebuilding = false; }) : result;
  }
  function register(entries: readonly PluginMetadata[]): Promise<void> {
    return acceptOperation(async () => {
      if (closed) throw new Error("Plugin manager is disposed.");
      if (entries.length && !options.load) throw new Error("Registering plugins requires a catalog loader.");
      const ids = new Set(records.keys());
      const staged = entries.map(({ id, name, description }) => {
        if (ids.has(id)) throw new Error(`Duplicate plugin: ${id}`);
        ids.add(id);
        const plugin = definePlugin({ id, host: () => ({ setup() {} }) });
        const view: ManagedPlugin = { id, name, description, enabled: false, status: "disabled", generation: 0 };
        return { plugin, view };
      });
      for (const record of staged) {
        const { id } = record.view;
        // Only startup registration uses saved preferences; a live addition is opt-in.
        desired[id] = false;
        explicitDisabled.add(id);
        records.set(id, record);
      }
      if (staged.length) emit();
    });
  }
  const list = (): readonly ManagedPlugin[] => [...records.values()].map(record => {
    const blockedBy = [...records.values()].filter(other => other !== record && (other.view.status === "active" || other.view.status === "starting") && other.plugin.requires?.some(required => record.plugin.provides?.some(provided => provided.id === required.id && provided.version === required.version))).map(other => other.plugin.id);
    return { ...record.view, ...(blockedBy.length ? { blockedBy } : {}) };
  });
  return {
    list,
    snapshot: () => ({ revision, plugins: list() }),
    start() {
      if (closed) return Promise.reject(new Error("Plugin manager is disposed."));
      return starting ??= enqueue(async () => {
        // Resolve enabled declarations before dependency ordering; disabled code stays unloaded.
        for (const record of records.values()) {
          if (!desired[record.plugin.id] || !options.load) continue;
          try { await prepare(record); }
          catch { record.view.status = "failed"; record.view.error = "Plugin activation failed."; emit(); }
        }
        for (const record of records.values()) {
          if (record.view.status === "failed") continue;
          try { await activate(record); } catch { /* Optional failures remain independently manageable. */ }
        }
      });
    },
    enable: id => mutate(id, "enable"), disable: id => mutate(id, "disable"), restart, register,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    client: contract => createContractClient(contract, () => providers.get(contract.id)),
    dispose() {
      if (disposing) return disposing;
      closed = true;
      for (const record of records.values()) withdraw(record);
      return disposing = enqueue(async () => {
        const errors: unknown[] = [];
        const ordered = new Set([...records.values(), ...activationOrder]);
        // Move activated entries to the end in actual dependency-first setup order.
        for (const record of activationOrder) { ordered.delete(record); ordered.add(record); }
        for (const record of [...ordered].reverse()) {
          try { await cleanup(record); if (record.poison) throw record.poison; record.view.status = "disabled"; }
          catch (error) { errors.push(error); record.view.status = "failed"; record.view.error = "Plugin cleanup failed; restart the server before retrying."; }
          emit();
        }
        listeners.clear();
        if (errors.length) throw new AggregateError(errors, "Plugin cleanup failed.");
      });
    },
  };
}
