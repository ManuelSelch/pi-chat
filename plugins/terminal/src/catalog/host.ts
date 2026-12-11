import { createTerminalPlugin, terminalContract, type TerminalServices } from "../host/index.js";
export function createPlugin(services: TerminalServices) {
  return { plugin: createTerminalPlugin(services), rpcContracts: [terminalContract] };
}
