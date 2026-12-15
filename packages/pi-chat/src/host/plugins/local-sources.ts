import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { PluginDiscoveryError, type DiscoverHostPlugins, type HostPluginCatalogEntry } from "@manuelselch/pi-server";
import type { FileLogger } from "@manuelselch/pi-server";
import type { createPluginBuildLoader } from "./build-loader.js";
import { hasPluginBuildScript, rebuildPlugin } from "./rebuild.js";

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected an object.");
  return value as Record<string, unknown>;
}

async function readPackage(directory: string, checkOutput = true) {
  const manifest = object(JSON.parse(await readFile(join(directory, "package.json"), "utf8")));
  const { id, name, description, host, web } = object(manifest.piPlugin);
  if (typeof id !== "string" || id.length > 128 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)
    || typeof name !== "string" || !name.trim() || typeof description !== "string" || !description.trim()
    || typeof host !== "string" || !/^\.\/[a-zA-Z0-9/_-]+$/.test(host) || web !== undefined || manifest.type !== "module")
    throw new Error("Expected a host-only ESM piPlugin manifest.");

  const entry = object(object(manifest.exports)[host]).import;
  if (typeof entry !== "string" || !/^\.\/dist\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.js$/.test(entry))
    throw new Error("Expected an ESM host export under dist/.");
  const output = join(directory, entry);
  if (checkOutput && (!(await lstat(output)).isFile() || relative(directory, await realpath(output)) !== relative(directory, output)))
    throw new Error("Expected a built host entry inside the package.");
  return { id, name, description, entry, buildable: hasPluginBuildScript(manifest) };
}

export function configuredHostPlugins(file: string, bundledIds: readonly string[], builds: ReturnType<typeof createPluginBuildLoader>, logger?: Pick<FileLogger, "warn">): DiscoverHostPlugins {
  const bundled = new Set(bundledIds);
  return async () => {
    let source: string;
    try { source = await readFile(file, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw new PluginDiscoveryError("Could not read plugin-sources.json.");
    }
    let paths: unknown;
    try { paths = JSON.parse(source); } catch { /* Report the config format, not raw parser text. */ }
    if (!Array.isArray(paths) || paths.some(item => typeof item !== "string" || !item.trim()))
      throw new PluginDiscoveryError("plugin-sources.json must contain a list of package directories.");

    const entries: HostPluginCatalogEntry[] = [];
    const ids = new Set(bundled);
    for (const [index, path] of (paths as string[]).entries()) {
      const info = await (async () => {
        try {
          const directory = await realpath(resolve(dirname(file), path));
          return { directory, ...await readPackage(directory) };
        } catch {
          throw new PluginDiscoveryError(`Plugin source ${index + 1} must be a built host-only ESM package with a piPlugin manifest.`);
        }
      })();
      if (ids.has(info.id)) throw new PluginDiscoveryError(`Duplicate plugin ID: ${info.id}.`);
      ids.add(info.id);
      entries.push({
        id: info.id, name: info.name, description: info.description, defaultEnabled: false, host: true, web: false, source: info.directory,
        ...(info.buildable ? { async rebuild() {
          const current = await readPackage(info.directory, false);
          if (current.id !== info.id || !current.buildable) throw new Error("Plugin build configuration changed.");
          await rebuildPlugin(info.directory, logger);
        } } : {}),
        async load() {
          const current = await readPackage(info.directory);
          if (current.id !== info.id) throw new Error("Plugin source ID changed.");
          return builds.load(info.directory, current.entry);
        },
      });
    }
    return entries;
  };
}
