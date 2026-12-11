import { definePlugin, type HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { kaneoContract } from "../contract.js";
import { createKaneoHost, type KaneoServices } from "./host.js";
import type { KaneoOptions } from "./api.js";

export function createKaneoPlugin(services: KaneoServices, options: KaneoOptions = {}) {
  return definePlugin({
    id: "kaneo", provides: [kaneoContract],
    host: async () => ({ setup(ctx: HostPluginContext) { ctx.provide(kaneoContract, createKaneoHost(services, options)); } }),
  });
}
export * from "../contract.js";
export type { KaneoOptions } from "./api.js";
export { createKaneoHost, type KaneoServices } from "./host.js";
