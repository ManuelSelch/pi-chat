import { pluginSnapshotSchema, type PluginSnapshot } from "@manuelselch/pi-sdk/protocol";

/** Plugin failures can contain import paths, credentials or arbitrary setup errors. */
export function publicPluginSnapshot(snapshot: PluginSnapshot): PluginSnapshot {
  return pluginSnapshotSchema.parse({ ...snapshot, plugins: snapshot.plugins.map(plugin => ({
    ...plugin, ...(plugin.error === undefined ? {} : { error: "Plugin lifecycle failed. Check the server logs." }),
  })) });
}
