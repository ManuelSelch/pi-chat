import { useMemo } from "react";
import type { PluginCommandDefinition } from "@manuelselch/pi-sdk/plugins";
import { useWorktrees } from "./stores/WorktreesProvider.js";

type Action = "create" | "move" | "push" | "merge" | "remove" | "here" | "main";
const keywords = ["worktree"] as const;
function useCommand(action: Action) {
  const w = useWorktrees();
  const detail = action === "push" ? w.push.unavailable ?? (w.push.details?.upstream ? `${w.push.details.ahead ?? 0} commits to push` : "Set upstream") : undefined;
  const context = useMemo(() => ({ repository: w.repository, branch: w.currentBranch, searchOnly: true, ...(detail ? { detail } : {}) }), [w.repository, w.currentBranch, detail]);
  const disabled = (!w.sessionId && action !== "create") || !w.host.connected || w.submitting || (action === "push" ? Boolean(w.push.unavailable) : (action === "merge" || action === "remove") && w.primary);
  const argument = w.sessionId && (action === "create" || action === "move") ? {
    label: "branch",
    submit: (value: string) => w.submitArgument(action, value),
  } : undefined;
  return { context, keywords, disabled, argument, runFromSearch: action === "create" ? w.openLauncher : undefined, run: () => {
    if (disabled) return;
    if (action === "create" && !w.sessionId) w.openLauncher();
    else if (action === "push") { w.dismiss(); w.push.open(); }
    else if (action === "create" || action === "move") { w.push.close(); w.open(action); }
    else if (action === "merge" || action === "remove") { w.dismiss(); w.push.close(); w.openLifecycle(action); }
    else { w.dismiss(); w.push.close(); w.freshSession(action === "here" ? "current" : "primary"); }
  } };
}

export const worktreeCommands: readonly PluginCommandDefinition[] = [
  { id: "worktrees.create", alias: "worktree", name: "New worktree", description: "Open a fresh session in a new worktree", placements: ["menus", "home"], useAction: () => useCommand("create") },
  { id: "worktrees.move", alias: "worktree-move", name: "Move session to worktree", description: "Move this conversation to a new worktree", placements: ["menus"], useAction: () => useCommand("move") },
  { id: "worktrees.push", alias: "worktree-push", name: "Push branch", description: "Push this worktree branch", placements: ["menus"], useAction: () => useCommand("push") },
  { id: "worktrees.merge", alias: "worktree-merge", name: "Merge worktree", description: "Merge into the primary checkout", placements: ["menus"], useAction: () => useCommand("merge") },
  { id: "worktrees.remove", alias: "worktree-remove", name: "Remove worktree", description: "Remove the checkout, keeping its branch and saved conversations", placements: ["menus"], useAction: () => useCommand("remove") },
  { id: "worktrees.here", alias: "new", name: "New session", description: "Open a fresh conversation in this checkout", placements: ["menus"], useAction: () => useCommand("here") },
  { id: "worktrees.main", alias: "worktree-main", name: "New in main", description: "Open a fresh conversation in the primary checkout", placements: ["menus"], useAction: () => useCommand("main") },
];
