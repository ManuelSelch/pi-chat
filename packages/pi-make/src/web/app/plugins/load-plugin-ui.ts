import type { ReactNode } from "react";
import { definePlugin, type Plugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";

/** Loaded contributions retain their declaration's identity, not a second UI identity. */
export interface LoadedPluginUI {
  readonly id: string;
  readonly ui: PluginUI<ReactNode>;
  readonly css?: string;
  /** Suspended roots retain provider state and draft awareness, but expose no UI. */
  readonly active?: boolean;
  /** Changing generation remounts only this activation. */
  readonly generation?: number;
}

/** Load and validate a static composition before rendering; never activates host logic. */
export async function loadPluginUIs(plugins: readonly Plugin<ReactNode>[]): Promise<readonly LoadedPluginUI[]> {
  const ids = new Set<string>();
  for (const plugin of plugins) {
    definePlugin(plugin);
    if (ids.has(plugin.id)) throw new Error(`Duplicate plugin: ${plugin.id}`);
    ids.add(plugin.id);
  }

  const loaded = await Promise.all(plugins.filter(plugin => plugin.web).map(async plugin => ({
    id: plugin.id,
    ui: await plugin.web!(),
  })));
  validatePluginUIs(loaded);
  return loaded;
}

const KNOWN_PLACEMENTS = new Set<string>([
  "settings.feature-toggles", "settings.agent-access", "side-panel", "session.header-context", "session.header-actions",
]);

function validatePluginUIs(plugins: readonly LoadedPluginUI[]): void {
  const commandIds = new Set<string>();
  const contributionIds = new Set<string>();
  const widgetActionIds = new Set<string>();
  for (const plugin of plugins) {
    for (const contribution of plugin.ui.contributions ?? []) {
      if (!contribution.id.startsWith(`${plugin.id}.`)) throw new Error(`Contribution ${contribution.id} must use the ${plugin.id} namespace.`);
      if (contributionIds.has(contribution.id)) throw new Error(`Duplicate contribution: ${contribution.id}`);
      contributionIds.add(contribution.id);
      const placement: string = contribution.placement;
      if (!KNOWN_PLACEMENTS.has(placement)) throw new Error(`Unknown UI placement: ${placement}`);
      if (contribution.placement === "side-panel") {
        if (!contribution.label?.trim() || typeof contribution.Icon !== "function")
          throw new Error(`Side-panel contribution ${contribution.id} needs a label and icon.`);
        if (contribution.tabOnly && (contribution.pinned || typeof contribution.useTabs !== "function"))
          throw new Error(`Tab-only contribution ${contribution.id} needs useTabs and cannot be pinned.`);
      }
      if (contribution.placement === "session.header-actions" && !contribution.label?.trim())
        throw new Error(`Header-action contribution ${contribution.id} needs a label.`);
    }
    for (const action of plugin.ui.widgetLinkActions ?? []) {
      if (!action.id.startsWith(`${plugin.id}.`)) throw new Error(`Widget-link action ${action.id} must use the ${plugin.id} namespace.`);
      if (widgetActionIds.has(action.id)) throw new Error(`Duplicate widget-link action: ${action.id}`);
      widgetActionIds.add(action.id);
      if (!action.label?.trim() || typeof action.Icon !== "function" || typeof action.useAction !== "function")
        throw new Error(`Widget-link action ${action.id} needs a label, icon and action hook.`);
    }
    for (const command of plugin.ui.commands ?? []) {
      if (!command.id.startsWith(`${plugin.id}.`)) throw new Error(`Command ${command.id} must use the ${plugin.id} namespace.`);
      if (commandIds.has(command.id)) throw new Error(`Duplicate command: ${command.id}`);
      commandIds.add(command.id);
      for (const placement of command.placements)
        if (placement !== "menus" && placement !== "projects" && placement !== "home") throw new Error(`Unknown command placement: ${placement}`);
    }
  }
}
