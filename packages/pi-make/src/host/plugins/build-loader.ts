import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { HostPluginModule } from "@manuelselch/pi-server";

type BuildFile = [path: string, content: Buffer, mode?: number];

async function readBuild(directory: string, prefix = "dist"): Promise<BuildFile[]> {
  const files: BuildFile[] = [];
  const entries = await readdir(join(directory, prefix), { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await readBuild(directory, path));
    else if (entry.isFile()) {
      const file = join(directory, path);
      files.push([path, await readFile(file), (await stat(file)).mode & 0o777]);
    }
    else throw new Error("Plugin builds must contain only regular files and directories.");
  }
  return files;
}

/** Give the entire relative import graph a fresh identity, while resolving installed dependencies normally. */
export function createPluginBuildLoader() {
  const copies = new Set<string>();
  const loaded = new Map<string, Promise<HostPluginModule>>();

  async function load(directory: string, entry: string): Promise<HostPluginModule> {
    const files: BuildFile[] = [["package.json", await readFile(join(directory, "package.json"))], ...await readBuild(directory)];
    const hash = createHash("sha256").update(directory).update("\0").update(entry);
    for (const [path, content, mode] of files) hash.update(JSON.stringify([path, content.length, mode])).update(content);
    const key = hash.digest("hex");
    const existing = loaded.get(key);
    if (existing) return existing;

    const pending = (async () => {
      // Stay under the original package root so native packages and its node_modules still resolve.
      // node_modules also keeps staged files out of source control and the dev-server watcher.
      const cache = join(directory, "node_modules", ".cache");
      await mkdir(cache, { recursive: true });
      const stage = await mkdtemp(join(cache, "pi-chat-plugin-"));
      copies.add(stage);
      try {
        for (const [path, content, mode] of files) {
          const output = join(stage, path);
          await mkdir(dirname(output), { recursive: true });
          await writeFile(output, content, { mode });
        }
        const module = await import(pathToFileURL(join(stage, entry)).href) as Partial<HostPluginModule>;
        if (typeof module.createPlugin !== "function") throw new Error("Missing host plugin factory.");
        return { createPlugin: module.createPlugin };
      } catch (error) {
        await rm(stage, { recursive: true, force: true });
        copies.delete(stage);
        throw error;
      }
    })();
    loaded.set(key, pending);
    try { return await pending; }
    catch (error) { loaded.delete(key); throw error; }
  }

  return {
    load,
    async close() {
      await Promise.allSettled(loaded.values());
      await Promise.all([...copies].map(path => rm(path, { recursive: true, force: true })));
      copies.clear();
      loaded.clear();
    },
  };
}
