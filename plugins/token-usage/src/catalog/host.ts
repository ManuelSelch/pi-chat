import { tokenUsagePlugin, tokenUsageContract } from "../host/index.js";

export function createPlugin() {
  return { plugin: tokenUsagePlugin, rpcContracts: [tokenUsageContract] };
}
