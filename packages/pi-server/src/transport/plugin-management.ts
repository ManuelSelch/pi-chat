import { pluginSnapshotSchema, type PluginSnapshot } from "@manuelselch/pi-sdk/protocol";

/** Structural boundary: the transport never imports or owns the plugin manager. */
export interface PluginManagement {
  snapshot(): PluginSnapshot;
  enable(pluginId: string): Promise<PluginSnapshot>;
  disable(pluginId: string): Promise<PluginSnapshot>;
  restart(pluginId: string, rebuild?: boolean): Promise<PluginSnapshot>;
  rescan?(): Promise<PluginSnapshot>;
  subscribe(listener: (snapshot: PluginSnapshot) => void): () => void;
}

/** Plugin failures can contain import paths, credentials or arbitrary setup errors. */
export function publicPluginSnapshot(snapshot: PluginSnapshot): PluginSnapshot {
  return pluginSnapshotSchema.parse({ ...snapshot, plugins: snapshot.plugins.map(plugin => ({
    ...plugin, ...(plugin.error === undefined ? {} : { error: "Plugin lifecycle failed. Check the server logs." }),
  })) });
}
