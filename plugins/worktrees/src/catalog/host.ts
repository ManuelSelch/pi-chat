import { createWorktreesPlugin, worktreesContract, type WorktreesServices } from "../host/index.js";

export function createPlugin(services: WorktreesServices) {
  return { plugin: createWorktreesPlugin(services), rpcContracts: [worktreesContract] };
}
