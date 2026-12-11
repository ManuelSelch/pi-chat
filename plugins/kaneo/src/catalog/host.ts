import { createKaneoPlugin, kaneoContract, type KaneoServices } from "../host/index.js";
export function createPlugin(services: KaneoServices) {
  return { plugin: createKaneoPlugin(services), rpcContracts: [kaneoContract] };
}
