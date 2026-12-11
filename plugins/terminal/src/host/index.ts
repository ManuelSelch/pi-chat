import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import { terminalContract } from "../contract.js";
import { TerminalHost, type TerminalServices, type TerminalHostOptions } from "./terminal-host.js";
export { terminalContract } from "../contract.js";
export { TerminalHost, type TerminalServices, type TerminalHostOptions } from "./terminal-host.js";

export function createTerminalPlugin(services: TerminalServices, options: TerminalHostOptions = {}) {
  return definePlugin({ id: "terminal", provides: [terminalContract], host: () => ({ setup(ctx) {
    const host = new TerminalHost(services, options);
    ctx.onCleanup(() => host.dispose());
    ctx.provide(terminalContract, {
      open: input => host.open(input.sessionId),
      start: input => host.control(input.sessionId, input.generation, "start"),
      stop: input => host.control(input.sessionId, input.generation, "stop"),
      restart: input => host.control(input.sessionId, input.generation, "restart"),
      write: input => host.write(input.sessionId, input.generation, input.data),
      resize: input => host.resize(input.sessionId, input.generation, input.cols, input.rows),
      read: input => host.read(input.sessionId, input.generation, input.cursor, input.wait),
    });
  } }) });
}
