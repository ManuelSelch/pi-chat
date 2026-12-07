import { folderOpeningPlugin, folderOpeningContract } from "../host/index.js";

export function createPlugin() {
  return { plugin: folderOpeningPlugin, rpcContracts: [folderOpeningContract] };
}
