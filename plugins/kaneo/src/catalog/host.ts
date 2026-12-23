import { createKaneoPlugin, kaneoContract, type KaneoServices } from "../host/index.js";
export function createPlugin(services: KaneoServices, settings?: Readonly<Record<string, string | boolean>>) {
  const { apiUrl, apiKey } = settings ?? {};
  const options = typeof apiUrl === "string" && typeof apiKey === "string" ? { apiUrl, apiKey } : {};
  return { plugin: createKaneoPlugin(services, options), rpcContracts: [kaneoContract] };
}
