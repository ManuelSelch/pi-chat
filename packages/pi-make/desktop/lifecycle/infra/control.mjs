import { setTimeout as delay } from "node:timers/promises";
import { readOperation, requestOperation } from "./service.mjs";
import { pluginSettingsFlag, readPluginSettings } from "./plugin-settings-pipe.mjs";
import { forwardPluginReload } from "./desktop-plugin-control.mjs";

const [action, directory, home, cwd, port, npm, input] = process.argv.slice(2);
if (action === "reload-plugin") {
  try { await forwardPluginReload(directory, await readPluginSettings()); }
  catch { process.exitCode = 1; }
} else {
  if (!["start", "stop", "replace"].includes(action)) throw new Error("Unknown desktop server action.");
  try {
    const settings = input === pluginSettingsFlag && action !== "stop" ? await readPluginSettings() : undefined;
    const id = await requestOperation(directory, action, { home, cwd, port: Number(port), nodePath: process.execPath, prebuilt: true }, npm, settings);
    const deadline = Date.now() + 85_000;
    while (Date.now() < deadline) {
      const operation = readOperation(directory);
      if (operation?.id === id && operation.phase === "succeeded") process.exit(0);
      if (operation?.id === id && operation.phase === "failed") throw new Error(operation.message);
      await delay(150);
    }
    throw new Error("Server operation is still pending. Check the log before retrying.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
