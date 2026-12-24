import { definePlugin, type Plugin, type RemoteContract } from "@manuelselch/pi-sdk/plugins";
import type { PluginSnapshot } from "@manuelselch/pi-sdk/protocol";
import type { ServerPluginServices } from "../index.js";
import type { AttachmentResolver } from "../runtime/contracts.js";
import { createPluginManager, type PluginMetadata } from "./manager.js";
import { PluginPreferenceStore } from "./preferences.js";
import type { PluginSessionTools, SessionToolContribution } from "./session-tools.js";

export interface PluginManagement {
  snapshot(): PluginSnapshot;
  enable(pluginId: string): Promise<PluginSnapshot>;
  disable(pluginId: string): Promise<PluginSnapshot>;
  restart(pluginId: string, rebuild?: boolean, rollbackWebBuild?: string): Promise<PluginSnapshot>;
  rescan?(): Promise<PluginSnapshot>;
  subscribe(listener: (snapshot: PluginSnapshot) => void): () => void;
}

export type HostPluginSettings = Readonly<Record<string, string | boolean>>;
export type HostPluginConfiguration = Readonly<Record<string, HostPluginSettings>>;

export interface HostPluginModule {
  createPlugin(services: ServerPluginServices, settings?: HostPluginSettings): {
    plugin: Plugin;
    rpcContracts: readonly RemoteContract[];
    resolveAttachments?: AttachmentResolver;
    /** Native Pi tools contributed to sessions by this managed activation. */
    sessionTools?: PluginSessionTools;
  };
}
export interface HostPluginCatalogEntry extends PluginMetadata {
  host: boolean;
  web: boolean;
  /** Canonical local directory used only to compare repeated discoveries. */
  source?: string;
  load(fresh?: boolean): Promise<HostPluginModule>;
  /** Optional build of this operator-configured package before fresh loading. */
  rebuild?(): Promise<void>;
  /** Stage host and browser output together without changing the live pair. */
  rebuildPair?(): Promise<{ host: HostPluginModule; webBuild?: string }>;
}

/** Only pass safe operator-facing messages, never raw filesystem or plugin errors. */
export class PluginDiscoveryError extends Error {}
export type DiscoverHostPlugins = () => Promise<readonly HostPluginCatalogEntry[]>;

/** Discovery is data-only; declaration loading and factory failures belong to activations. */
export async function createCatalogRuntime(catalog: readonly HostPluginCatalogEntry[], services: ServerPluginServices, preferencesFile?: string, discover?: DiscoverHostPlugins, settings?: HostPluginConfiguration) {
  const preferences = preferencesFile ? new PluginPreferenceStore(preferencesFile) : undefined;
  const entries = new Map(catalog.map(entry => [entry.id, entry]));
  const desired = { ...Object.fromEntries(catalog.filter(entry => entry.source).map(entry => [entry.id, false])), ...await preferences?.load() };
  let scans = Promise.resolve<unknown>(undefined);
  const exposure = new Map<string, readonly RemoteContract[]>();
  const resolvers = new Map<string, AttachmentResolver>();
  const sessionTools = new Map<string, SessionToolContribution>();
  const definitions = catalog.map(entry => definePlugin({ id: entry.id, host: () => ({ setup() {} }) }));
  const appliedSettings = new Map(Object.entries(settings ?? {}));
  type Pair = { host: HostPluginModule; webBuild?: string };
  const activePairs = new Map<string, Pair>();
  const previousPairs = new Map<string, Pair>();
  async function load(id: string, fresh: boolean | undefined, values: HostPluginSettings | undefined, candidate?: Pair) {
    const entry = entries.get(id)!;
    const module = (candidate ?? activePairs.get(id))?.host ?? await entry.load(fresh);
    const declaration = module.createPlugin(services, values && Object.freeze({ ...values }));
    if (declaration.plugin.id !== entry.id) throw new Error("Plugin catalog identity mismatch.");
    for (const contract of declaration.rpcContracts) {
      if (!declaration.plugin.provides?.includes(contract)) throw new Error("Plugin RPC exposure is not provided.");
      if ([...exposure].some(([owner, contracts]) => owner !== id && contracts.some(item => item.id === contract.id))) throw new Error("Duplicate exposed contract.");
    }
    return definePlugin({ ...declaration.plugin, host: async () => ({ setup: async context => {
      exposure.set(id, declaration.rpcContracts);
      context.onCleanup(() => { exposure.delete(id); });
      if (declaration.resolveAttachments) {
        if (resolvers.size) throw new Error("Duplicate attachment resolver.");
        resolvers.set(entry.id, declaration.resolveAttachments);
        context.onCleanup(() => { resolvers.delete(entry.id); });
      }
      if (declaration.sessionTools) {
        sessionTools.set(id, { pluginId: id, signal: context.signal, register: declaration.sessionTools });
        context.onCleanup(() => { sessionTools.delete(id); });
      }
      const host = await declaration.plugin.host?.();
      if (host) await host.setup(context);
    } }) });
  }
  const runtime = createPluginManager(definitions, {
    desired, metadata: catalog, persist: preferences ? value => preferences.save(value) : undefined,
    buildFor: id => {
      const entry = entries.get(id);
      return entry?.host && entry.rebuild ? () => entry.rebuild!() : undefined;
    },
    load: (id, fresh) => load(id, fresh, appliedSettings.get(id)),
  });
  async function replace(id: string, rebuild: boolean, values: HostPluginSettings | undefined, applied?: () => void) {
    const entry = entries.get(id);
    if (rebuild && entry?.rebuildPair) {
      let candidate: Pair;
      let previous: Pair;
      await runtime.restart(id, true, {
        async build() {
          previous = activePairs.get(id) ?? { host: await entry.load() };
          candidate = await entry.rebuildPair!();
        },
        load: () => load(id, false, values, candidate),
        applied() { previousPairs.set(id, previous); activePairs.set(id, candidate); applied?.(); },
      });
    } else await runtime.restart(id, rebuild, { load: () => load(id, true, values), applied: () => applied?.() });
  }
  async function reloadPluginSettings(id: string, values: HostPluginSettings | undefined, rebuild = false): Promise<void> {
    if (!entries.get(id)?.host) throw new Error("Plugin settings require a host plugin.");
    const candidate = values && Object.freeze({ ...values });
    await replace(id, rebuild, candidate, () => {
      if (candidate) appliedSettings.set(id, candidate);
      else appliedSettings.delete(id);
    });
  }
  const management: PluginManagement = {
    snapshot: () => {
      const snapshot = runtime.snapshot();
      return { revision: snapshot.revision, plugins: snapshot.plugins.map(plugin => {
        const entry = entries.get(plugin.id);
        const webBuild = activePairs.get(plugin.id)?.webBuild;
        return {
          ...plugin,
          ...(entry?.host && (entry.rebuild || entry.rebuildPair) ? { rebuildable: true as const } : {}),
          ...(webBuild ? { webBuild } : {}),
        };
      }) };
    },
    enable: async id => { await runtime.enable(id); return management.snapshot(); },
    disable: async id => { await runtime.disable(id); return management.snapshot(); },
    async restart(id, rebuild, rollbackWebBuild) {
      if (rollbackWebBuild) {
        let previous: Pair;
        await runtime.restart(id, false, {
          load() {
            const pair = previousPairs.get(id);
            if (!pair || activePairs.get(id)?.webBuild !== rollbackWebBuild) throw new Error("This build is no longer current.");
            previous = pair;
            return load(id, false, appliedSettings.get(id), pair);
          },
          applied() { activePairs.set(id, previous); previousPairs.delete(id); },
        });
      } else if (rebuild && entries.get(id)?.rebuildPair) await replace(id, true, appliedSettings.get(id));
      else await runtime.restart(id, rebuild);
      return management.snapshot();
    },
    ...(discover ? { rescan() {
      const scan = scans.then(async () => {
        const discovered = await discover();
        const ids = new Set<string>();
        const additions = discovered.filter(entry => {
          const known = entries.get(entry.id);
          if (ids.has(entry.id) || (known && known !== entry && (!entry.source || known.source !== entry.source)))
            throw new PluginDiscoveryError(`Duplicate plugin ID: ${entry.id}.`);
          ids.add(entry.id);
          return !known;
        });
        for (const entry of additions) entries.set(entry.id, entry);
        try { await runtime.register(additions); }
        catch (error) {
          for (const entry of additions) entries.delete(entry.id);
          throw error;
        }
        return management.snapshot();
      });
      scans = scan.catch(() => undefined);
      return scan;
    } } : {}),
    subscribe: listener => runtime.subscribe(() => listener(management.snapshot())),
  };
  const resolveAttachments: AttachmentResolver = async (sessionId, references) => {
    const available = runtime.list().find(plugin => plugin.status === "active" && resolvers.has(plugin.id));
    if (!available) throw new Error("Attachments are not enabled on this server.");
    const resolver = resolvers.get(available.id)!;
    const result = await resolver(sessionId, references);
    const current = runtime.list().find(plugin => plugin.id === available.id);
    if (current?.status !== "active" || current.generation !== available.generation || resolvers.get(available.id) !== resolver) throw new Error("Attachment activation ended.");
    return result;
  };
  return {
    runtime, management, reloadPluginSettings, rpcContracts: () => [...exposure.values()].flat(), resolveAttachments,
    sessionTools: () => runtime.list().flatMap(plugin => {
      const contribution = sessionTools.get(plugin.id);
      return contribution && plugin.status === "active" && !contribution.signal.aborted ? [contribution] : [];
    }),
  };
}
