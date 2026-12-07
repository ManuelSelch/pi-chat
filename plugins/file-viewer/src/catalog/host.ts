import { createFileViewerPlugin, fileViewerContract, type FileViewerServices } from "../host/index.js";

export function createPlugin(services: FileViewerServices) {
  return { plugin: createFileViewerPlugin(services), rpcContracts: [fileViewerContract] };
}
