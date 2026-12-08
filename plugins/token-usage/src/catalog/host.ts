import { tokenUsagePlugin, tokenUsageContract } from "../host/index.js";
import { activityContract } from "../activity/contract.js";

export function createPlugin() {
  return { plugin: tokenUsagePlugin, rpcContracts: [tokenUsageContract, activityContract] };
}
