import { createWorktreesPlugin, worktreesContract, type WorktreesServices } from "../host/index.js";
import { createWorktreeSessionTools } from "../host/session-tools.js";

export function createPlugin(services: WorktreesServices) {
  return { plugin: createWorktreesPlugin(services), rpcContracts: [worktreesContract], sessionTools: createWorktreeSessionTools() };
}
