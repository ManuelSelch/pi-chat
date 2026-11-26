/** Pi Chat commands share a detached lifecycle helper; no command replaces its own host. */
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { resolveNpmCli } from "../src/shared/node/npm-command.js";
import { discover, probePort, readConfig, readOperation, requestOperation, stateDirectory } from "../src/host/lifecycle/service.mjs";

const DEFAULT_PORT = 8788;
const OPERATION_TIMEOUT_MS = 600_000;

function projectHome(): string {
  if (process.env.PI_CHAT_HOME?.trim()) return resolve(process.env.PI_CHAT_HOME.trim());
  const self = fileURLToPath(import.meta.url);
  let real = self;
  try { real = realpathSync(self); } catch { /* Non-symlink loaders already supply the package path. */ }
  return resolve(dirname(real), "..");
}

function openBrowser(url: string): void {
  const [command, args] = process.platform === "darwin" ? ["open", [url]] :
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  const child = spawn(command as string, args as string[], { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
}

function parseArgs(args: string): { port: number; cwd?: string; open: boolean } {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  let port = Number(process.env.PI_CHAT_PORT ?? DEFAULT_PORT);
  let cwd: string | undefined;
  let open = true;
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if ((token === "--port" || token === "-p") && tokens[index + 1]) port = Number(tokens[++index]);
    else if (token === "--cwd" && tokens[index + 1]) cwd = resolve(tokens[++index]!);
    else if (token === "--no-open") open = false;
    else if (/^\d+$/.test(token)) port = Number(token);
  }
  return { port, cwd, open };
}

export default function piChatExtension(pi: ExtensionAPI): void {
  async function status(ctx: ExtensionCommandContext): Promise<void> {
    const directory = stateDirectory();
    const operation = readOperation(directory);
    if (operation && !["succeeded", "failed"].includes(operation.phase)) {
      ctx.ui.notify(`${operation.message} Status/logs: ${directory}`, "info");
      return;
    }
    const running = await discover(directory);
    if (running) {
      ctx.ui.notify(`Pi Chat: running on http://127.0.0.1:${running.port} (project ${running.cwd}, pid ${running.pid})`, "info");
      return;
    }
    if (operation?.phase === "failed") {
      ctx.ui.notify(operation.message, "error");
      return;
    }
    const port = readConfig(directory)?.port ?? Number(process.env.PI_CHAT_PORT ?? DEFAULT_PORT);
    if (await probePort(port) === "pi-chat") {
      ctx.ui.notify(`Pi Chat: running on http://127.0.0.1:${port}, started outside these commands.`, "info");
      return;
    }
    ctx.ui.notify("Pi Chat: stopped. Use /pi-chat start or /pi-chat restart.", "info");
  }

  async function lifecycle(action: "start" | "stop" | "restart", args: string, ctx: ExtensionCommandContext): Promise<void> {
    const directory = stateDirectory();
    const options = parseArgs(args);
    if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
      ctx.ui.notify("Pi Chat port must be an integer between 1 and 65535.", "error");
      return;
    }
    const recorded = readConfig(directory);
    const initial = { home: projectHome(), cwd: options.cwd ?? ctx.cwd, port: options.port, nodePath: process.execPath };
    const config = action === "start" ? initial : recorded ?? initial;
    try {
      if (action === "start") {
        const running = await discover(directory);
        if (running) {
          if (options.open) openBrowser(`http://127.0.0.1:${running.port}`);
          ctx.ui.notify(`Pi Chat already runs on http://127.0.0.1:${running.port} (pid ${running.pid})`, "info");
          return;
        }
        if (!recorded && await probePort(config.port) === "pi-chat") {
          if (options.open) openBrowser(`http://127.0.0.1:${config.port}`);
          ctx.ui.notify(`Pi Chat already runs on http://127.0.0.1:${config.port}, started outside these commands. Stop/restart cannot manage it.`, "info");
          return;
        }
      }
      if (action === "stop" && !recorded) {
        ctx.ui.notify("No managed Pi Chat server is registered.", "warning");
        return;
      }
      const npmCli = action === "stop" ? "" : resolveNpmCli(config.nodePath);
      const id = await requestOperation(directory, action, config, npmCli);
      ctx.ui.notify(`${action === "restart" ? "Restarting" : action === "stop" ? "Stopping" : "Starting"} Pi Chat independently of this session. Active tools stop during restart. Logs: ${directory}`, "info");
      let lastPhase = "queued";
      const deadline = Date.now() + OPERATION_TIMEOUT_MS;
      while (Date.now() < deadline) {
        const operation = readOperation(directory);
        if (operation?.id !== id) {
          ctx.ui.notify(`Pi Chat operation changed; inspect /pi-chat and ${directory}.`, "warning");
          return;
        }
        if (operation.phase === "succeeded" || operation.phase === "failed") {
          if (operation.phase === "succeeded" && action === "start" && options.open) openBrowser(`http://127.0.0.1:${config.port}`);
          ctx.ui.notify(operation.message, operation.phase === "succeeded" ? "info" : "error");
          return;
        }
        if (operation.phase !== lastPhase) {
          ctx.ui.notify(operation.message, "info");
          lastPhase = operation.phase;
        }
        await new Promise(done => setTimeout(done, 400));
      }
      ctx.ui.notify(`Pi Chat operation was not confirmed within 10 minutes; the helper may still be running. Check /pi-chat and ${directory}.`, "error");
    } catch (error) {
      ctx.ui.notify(`Pi Chat ${action} failed: ${String(error)}`, "error");
    }
  }

  pi.registerCommand("pi-chat", {
    description: "Pi Chat server: /pi-chat [start [--port N] [--cwd PATH] [--no-open] | stop | restart]; no arguments shows status",
    getArgumentCompletions: prefix => {
      const matches = ["start", "stop", "restart"].filter(value => value.startsWith(prefix));
      return matches.length ? matches.map(value => ({ value, label: value })) : null;
    },
    handler: async (args, ctx) => {
      const input = args.trim();
      const separator = input.search(/\s/);
      const subcommand = separator === -1 ? input : input.slice(0, separator);
      const rest = separator === -1 ? "" : input.slice(separator).trimStart();
      if (!subcommand) return status(ctx);
      if (subcommand === "start") return lifecycle("start", rest, ctx);
      if (subcommand === "stop" && !rest) return lifecycle("stop", "", ctx);
      if (subcommand === "restart" && !rest) return lifecycle("restart", "", ctx);
      ctx.ui.notify("Usage: /pi-chat [start [--port N] [--cwd PATH] [--no-open] | stop | restart]. No arguments shows status.", "warning");
    },
  });
}
