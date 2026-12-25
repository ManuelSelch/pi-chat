import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import type { ReactNode } from "react";
import { worktreesContract } from "../contract.js";
import { worktreeCommands } from "./commands.js";
import { WorktreeWorkspace, useWorktreeWorkspace } from "./containers/WorktreeWorkspace.js";
import { HeaderContext } from "./containers/HeaderContext.js";
import { WorktreesProvider, useWorktrees } from "./stores/WorktreesProvider.js";

export const worktreesUI: PluginUI<ReactNode> = {
  Provider: WorktreesProvider,
  commands: worktreeCommands,
  useRefreshCommands: () => {
    const w = useWorktrees();
    return () => { w.push.refresh(); w.refreshContext(); };
  },
  Workspace: WorktreeWorkspace,
  useWorkspace: useWorktreeWorkspace,
  contributions: [
    { id: "worktrees.context", placement: "session.header-context", Component: HeaderContext },
  ],
};

export const worktreesPlugin = definePlugin({
  id: "worktrees",
  provides: [worktreesContract],
  web: () => worktreesUI,
});

export * from "../contract.js";
export { WorktreeLauncher } from "./components/WorktreeLauncher.js";
