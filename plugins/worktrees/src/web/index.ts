import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import type { ReactNode } from "react";
import { worktreesContract } from "../contract.js";
import { HeaderAction } from "./components/HeaderAction.js";
import { HeaderContext } from "./components/HeaderContext.js";
import { WorktreesProvider } from "./stores/WorktreesProvider.js";

export const worktreesUI: PluginUI<ReactNode> = {
  Provider: WorktreesProvider,
  contributions: [
    { id: "worktrees.context", placement: "session.header-context", Component: HeaderContext },
    { id: "worktrees.create", placement: "session.header-actions", label: "New worktree session", Component: HeaderAction },
  ],
};

export const worktreesPlugin = definePlugin({
  id: "worktrees",
  provides: [worktreesContract],
  web: () => worktreesUI,
});

export * from "../contract.js";
