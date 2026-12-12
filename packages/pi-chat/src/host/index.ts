import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { installInstanceRoute } from "./lifecycle/instance-route.js";
import { bundledPluginIds, pluginCatalog } from "../generated/plugin-catalog-host.js";
import { createPiServer, createFileLogger, type HostPluginModule } from "@manuelselch/pi-server";
import { createPluginBuildLoader } from "./plugins/build-loader.js";
import { configuredHostPlugins } from "./plugins/local-sources.js";

const host = process.env.PI_CHAT_HOST ?? "127.0.0.1";
const port = Number(process.env.PI_CHAT_PORT ?? 8788);
const cwd = resolve(process.env.PI_CHAT_CWD ?? process.cwd());

const isDevelopment = process.env.PI_CHAT_DEV === "1";
const logger = createFileLogger();
const builds = createPluginBuildLoader();
const pluginCatalogWithReload = pluginCatalog.map(entry => {
  let loaded: HostPluginModule | undefined;
  return { ...entry, async load(fresh?: boolean) {
    if (!fresh) return loaded ?? entry.load();
    const filename = fileURLToPath(import.meta.resolve(entry.specifier));
    const directory = entry.buildEntry.slice(2).split("/").reduce(path => dirname(path), filename);
    return loaded = await builds.load(directory, entry.buildEntry);
  } };
});
const configDirectory = resolve(homedir(), ".pi/agent/pi-chat");
const server = await createPiServer({
  staticDirectory: isDevelopment ? undefined : resolve("dist/web"), logger,
  pluginCatalog: pluginCatalogWithReload,
  discoverPlugins: configuredHostPlugins(resolve(process.env.PI_CHAT_PLUGIN_SOURCES ?? resolve(configDirectory, "plugin-sources.json")), bundledPluginIds, builds),
  pluginPreferencesFile: resolve(process.env.PI_CHAT_PLUGIN_PREFERENCES ?? resolve(configDirectory, "plugins.json")),
}).catch(async error => {
  await builds.close();
  throw error;
});
installInstanceRoute(server.httpServer);

server.httpServer.listen(port, host, () => {
  console.log(`Pi Chat server: http://${host}:${port}`);
  console.log(`Pi project: ${cwd}`);
  console.log(`Pi Chat log: ${resolve(process.env.PI_CHAT_LOG_DIR ?? `${homedir()}/.pi/agent/logs`, "pi-chat.log")}`);
  logger.info("server.started", { host, port, projectDirectory: cwd });
});

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  try { await server.close(); }
  finally {
    await builds.close();
    await logger.close();
  }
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
