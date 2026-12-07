import { createFileOpeningPlugin, fileOpeningContract, type FileOpeningServices } from "../host/index.js";

export function createPlugin(services: FileOpeningServices) {
  return { plugin: createFileOpeningPlugin(services), rpcContracts: [fileOpeningContract] };
}
