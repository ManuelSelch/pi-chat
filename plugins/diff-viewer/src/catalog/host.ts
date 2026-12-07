import { diffViewerPlugin, diffViewerContract } from "../host/index.js";

export function createPlugin() {
  return { plugin: diffViewerPlugin, rpcContracts: [diffViewerContract] };
}
