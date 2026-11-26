import { renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { homedir } from "node:os";
import { createRestartService } from "./restart-service.js";
import { createAttachmentsPlugin, attachmentsContract } from "@manuelselch/pi-plugin-attachments/host";
import type { AttachmentResolver } from "@manuelselch/pi-server";
import { createPiServer, createFileLogger } from "@manuelselch/pi-server";
import { installVersionRoute } from "./version-route.js";
import { packageVersion } from "../shared/node/package-version.js";
import { createFileOpeningPlugin } from "@manuelselch/pi-plugin-file-opening/host";
import { fileOpeningContract } from "@manuelselch/pi-plugin-file-opening";
import { folderOpeningPlugin } from "@manuelselch/pi-plugin-folder-opening";
import { folderOpeningContract } from "@manuelselch/pi-plugin-folder-opening";
import { diffViewerPlugin, diffViewerContract } from "@manuelselch/pi-plugin-diff-viewer";

const host = process.env.PI_CHAT_HOST ?? "127.0.0.1";
const port = Number(process.env.PI_CHAT_PORT ?? 8788);
const cwd = resolve(process.env.PI_CHAT_CWD ?? process.cwd());

const isDevelopment = process.env.PI_CHAT_DEV === "1";
const logger = createFileLogger();
const restart = createRestartService({ build: async () => undefined, shutdown: () => void shutdown() });
let resolveAttachments: AttachmentResolver;
const server = await createPiServer({
  staticDirectory: isDevelopment ? undefined : resolve("dist/web"), logger,
  plugins: services => {
    const attachments = createAttachmentsPlugin(services);
    resolveAttachments = attachments.resolve;
    return [createFileOpeningPlugin(services), folderOpeningPlugin, diffViewerPlugin, attachments.plugin];
  },
  resolveAttachments: (sessionId, references) => resolveAttachments(sessionId, references),
  pluginRpcContracts: [fileOpeningContract, folderOpeningContract, diffViewerContract, attachmentsContract],
});
installVersionRoute(server.httpServer, packageVersion(import.meta.resolve("@manuelselch/pi-server")));

// Signals do not acquire WebSocket control, so existing browsers can reconnect.
process.on("SIGUSR2", () => {
  if (!process.env.PI_CHAT_PID_FILE) {
    logger.warn("server.restart_rejected", { message: "Signal restart requires a managed server." });
    return;
  }
  void restart.restart().then(failure => {
    if (failure) logger.error("server.restart_failed", { message: failure });
  }).catch(error => {
    logger.error("server.restart_failed", { message: error instanceof Error ? error.message : String(error) });
  });
});

server.httpServer.listen(port, host, () => {
  // Restarting from the browser replaces this process, so the pid the slash
  // commands stop has to be rewritten by whoever is actually listening.
  const pidFile = process.env.PI_CHAT_PID_FILE;
  if (pidFile) {
    // Publish atomically so restart observers never remove a partially written record.
    const temporary = `${pidFile}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify({ pid: process.pid, port, cwd, nodePath: process.execPath, restartSignal: "SIGUSR2" }));
    renameSync(temporary, pidFile);
  }
  console.log(`Pi Chat server: http://${host}:${port}`);
  console.log(`Pi project: ${cwd}`);
  console.log(`Pi Chat log: ${resolve(process.env.PI_CHAT_LOG_DIR ?? `${homedir()}/.pi/agent/logs`, "pi-chat.log")}`);
  logger.info("server.started", { host, port, projectDirectory: cwd });
});

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  await server.close();
  await logger.close();
  process.exit(0);
}

server.httpServer.on("error", (error) => logger.error("server.error", { message: error.message }));
process.on("uncaughtException", (error) => {
  logger.error("process.uncaught_exception", { message: error.message, stack: error.stack?.slice(0, 2048) });
  console.error(error);
});
process.on("unhandledRejection", (reason) => {
  logger.error("process.unhandled_rejection", { message: reason instanceof Error ? reason.message : String(reason).slice(0, 512) });
});

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
