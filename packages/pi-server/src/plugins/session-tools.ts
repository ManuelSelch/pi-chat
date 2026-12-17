import type { ExtensionAPI, ExtensionFactory } from "@earendil-works/pi-coding-agent";
import type { CancellationSignal } from "@manuelselch/pi-sdk";
import type { PluginAgentSessions } from "@manuelselch/pi-sdk/plugins";

export type PluginSessionTools = (pi: Pick<ExtensionAPI, "on" | "registerTool">, sessions: PluginAgentSessions) => void | Promise<void>;

export interface SessionToolContribution {
  pluginId: string;
  signal: CancellationSignal;
  register: PluginSessionTools;
}

/** Pi reloads this factory with its other resources; consult the active catalog each time. */
export function pluginSessionExtension(
  contributions: () => readonly SessionToolContribution[],
  sessions: (signal: CancellationSignal) => PluginAgentSessions,
  onError: (pluginId: string, error: unknown) => void,
): ExtensionFactory {
  return async pi => {
    const installed = new Set<string>();
    for (const { pluginId, signal, register } of contributions()) {
      if (signal.aborted) continue;
      try {
        // Stage declarations until setup succeeds, so a failed plugin cannot shadow another tool.
        const tools = new Map<string, () => void>();
        await register({
          on: pi.on,
          registerTool(definition) {
            if (installed.has(definition.name) || tools.has(definition.name)) throw new Error(`Duplicate plugin tool: ${definition.name}`);
            tools.set(definition.name, () => pi.registerTool({
              ...definition,
              async execute(...args) {
                if (signal.aborted) throw new Error(`Plugin ${pluginId} is no longer active. Reload this session to refresh its tools.`);
                return definition.execute(...args);
              },
            }));
          },
        }, sessions(signal));
        if (!signal.aborted) for (const [name, install] of tools) {
          install();
          installed.add(name);
        }
      } catch (error) { onError(pluginId, error); }
    }
  };
}
