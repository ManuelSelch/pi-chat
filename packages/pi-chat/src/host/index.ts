import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { installInstanceRoute } from "./lifecycle/instance-route.js";
import { startDesktopPluginControl } from "./lifecycle/desktop-plugin-control.mjs";
import { pluginSettingsFlag, readPluginSettings } from "./lifecycle/plugin-settings-pipe.mjs";
import { bundledPluginIds, pluginCatalog } from "../generated/plugin-catalog-host.js";
import { createPiServer, createFileLogger } from "@manuelselch/pi-server";
import { createPluginBuildLoader } from "./plugins/build-loader.js";
import { configuredHostPlugins } from "./plugins/local-sources.js";
import { createBundledRebuilds } from "./plugins/bundled-rebuild.js";
import { createPluginWebBuilds } from "./plugins/web-builds.js";

const host = process.env.PI_CHAT_HOST ?? "127.0.0.1";
const port = Number(process.env.PI_CHAT_PORT ?? 8788);
const cwd = resolve(process.env.PI_CHAT_CWD ?? process.cwd());

const isDevelopment = process.env.PI_CHAT_DEV === "1";
const logger = createFileLogger();
const builds = createPluginBuildLoader();
const webBuilds = createPluginWebBuilds();
const bundledRebuilds = createBundledRebuilds(webBuilds.build, logger);
const desktopManaged = process.argv.includes("--desktop-plugin-control");
const checkout = process.env.PI_CHAT_PLUGIN_CHECKOUT || (!desktopManaged && fileURLToPath(new URL("../../../..", import.meta.url)));
const pluginCatalogWithReload = await Promise.all(pluginCatalog.map(async entry => {
  const rebuildPair = checkout ? await bundledRebuilds.hook(resolve(checkout), entry) : undefined;
  return {
    ...entry, ...(rebuildPair && { rebuildPair }),
    async load(fresh?: boolean) {
      if (!fresh || entry.web) return entry.load();
      // Host-only Reload can still take an already compiled package without a browser build.
      const filename = fileURLToPath(import.meta.resolve(entry.specifier));
      const directory = entry.buildEntry.slice(2).split("/").reduce(path => dirname(path), filename);
      return builds.load(directory, entry.buildEntry);
    },
  };
}));
const configDirectory = resolve(homedir(), ".pi/agent/pi-chat");
const pluginSettings = process.argv.includes(pluginSettingsFlag) ? await readPluginSettings() : undefined;
const desktopCatalog: { id: string }[] = desktopManaged ? JSON.parse(await readFile("src/generated/plugin-settings.json", "utf8")) : [];
const server = await createPiServer({
  allowedBrowserOrigins: process.env.PI_SERVER_ALLOWED_BROWSER_ORIGINS?.split(",").map(origin => origin.trim()).filter(Boolean),
  pluginSettings: pluginSettings?.values,
  staticDirectory: isDevelopment ? undefined : resolve("dist/web"), logger,
  pluginCatalog: pluginCatalogWithReload,
  discoverPlugins: configuredHostPlugins(resolve(process.env.PI_CHAT_PLUGIN_SOURCES ?? resolve(configDirectory, "plugin-sources.json")), bundledPluginIds, builds, logger),
  pluginPreferencesFile: resolve(process.env.PI_CHAT_PLUGIN_PREFERENCES ?? resolve(configDirectory, "plugins.json")),
}).catch(async error => {
  await Promise.all([builds.close(), bundledRebuilds.close()]);
  throw error;
});
const closeDesktopControl = desktopManaged ? await startDesktopPluginControl(process.env.PI_CHAT_INSTANCE_ID!, pluginSettings,
  new Set(desktopCatalog.map(schema => schema.id)), server.reloadPluginSettings!).catch(async error => {
  await server.close();
  await Promise.all([builds.close(), bundledRebuilds.close()]);
  throw error;
}) : undefined;
webBuilds.install(server.httpServer);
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
  try {
    closeDesktopControl?.();
    await server.close();
  }
  finally {
    await Promise.all([builds.close(), bundledRebuilds.close()]);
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
