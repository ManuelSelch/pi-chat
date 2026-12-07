import { definePlugin, type Plugin, type RemoteContract } from "@manuelselch/pi-sdk/plugins";
import type { ServerPluginServices } from "../index.js";
import type { AttachmentResolver } from "../runtime/contracts.js";
import { createPluginManager, type PluginMetadata } from "./manager.js";
import { PluginPreferenceStore } from "./preferences.js";
import type { PluginManagement } from "../transport/plugin-management.js";

export interface HostPluginModule {
  createPlugin(services: ServerPluginServices): {
    plugin: Plugin;
    rpcContracts: readonly RemoteContract[];
    resolveAttachments?: AttachmentResolver;
  };
}
export interface HostPluginCatalogEntry extends PluginMetadata {
  host: boolean;
  web: boolean;
  load(): Promise<HostPluginModule>;
}

/** Discovery is data-only; declaration loading and factory failures belong to activations. */
export async function createCatalogRuntime(catalog: readonly HostPluginCatalogEntry[], services: ServerPluginServices, preferencesFile?: string) {
  const preferences = preferencesFile ? new PluginPreferenceStore(preferencesFile) : undefined;
  const desired = await preferences?.load();
  const exposure = new Map<string, readonly RemoteContract[]>();
  const resolvers = new Map<string, AttachmentResolver>();
  const definitions = catalog.map(entry => definePlugin({ id: entry.id, host: () => ({ setup() {} }) }));
  const runtime = createPluginManager(definitions, {
    desired, metadata: catalog, persist: preferences ? value => preferences.save(value) : undefined,
    async load(id) {
      const entry = catalog.find(item => item.id === id)!;
      const module = await entry.load();
      const declaration = module.createPlugin(services);
      if (declaration.plugin.id !== entry.id) throw new Error("Plugin catalog identity mismatch.");
      for (const contract of declaration.rpcContracts) {
        if (!declaration.plugin.provides?.includes(contract)) throw new Error("Plugin RPC exposure is not provided.");
        if ([...exposure].some(([owner, contracts]) => owner !== id && contracts.some(item => item.id === contract.id))) throw new Error("Duplicate exposed contract.");
      }
      exposure.set(id, declaration.rpcContracts);
      return definePlugin({ ...declaration.plugin, host: async () => ({ setup: async context => {
        if (declaration.resolveAttachments) {
          if (resolvers.size) throw new Error("Duplicate attachment resolver.");
          resolvers.set(entry.id, declaration.resolveAttachments);
          context.onCleanup(() => { resolvers.delete(entry.id); });
        }
        const host = await declaration.plugin.host?.();
        if (host) await host.setup(context);
      } }) });
    },
  });
  const management: PluginManagement = {
    snapshot: () => ({ ...runtime.snapshot(), plugins: [...runtime.list()] }),
    enable: async id => { await runtime.enable(id); return management.snapshot(); },
    disable: async id => { await runtime.disable(id); return management.snapshot(); },
    restart: async id => { await runtime.restart(id); return management.snapshot(); },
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
  return { runtime, management, rpcContracts: () => [...exposure.values()].flat(), resolveAttachments };
}
