import { cp, mkdir, mkdtemp, readFile, rm, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { FileLogger, HostPluginModule } from "@manuelselch/pi-server";
import { hasPluginBuildScript, rebuildPlugin } from "./rebuild.js";

interface Manifest {
  name?: string;
  piPlugin?: { id?: string; host?: string; web?: string };
  exports?: Record<string, { import?: string }>;
}
interface Entry { id: string; specifier: string; workspace: string; web: boolean }
const builtEntry = /^\.\/dist\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.js$/;

async function readSource(directory: string, entry: Entry) {
  const manifest: Manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  const { id, host, web } = manifest.piPlugin ?? {};
  const hostEntry = host && manifest.exports?.[host]?.import;
  const webEntry = web && manifest.exports?.[web]?.import;
  if (id !== entry.id || `${manifest.name}${host?.slice(1)}` !== entry.specifier || !hostEntry || !builtEntry.test(hostEntry)
    || entry.web !== !!web || (entry.web && (!webEntry || !builtEntry.test(webEntry))) || !hasPluginBuildScript(manifest))
    throw new Error("Plugin source manifest does not match the running catalog.");
  return { hostEntry, webEntry };
}

export function createBundledRebuilds(buildWeb: (directory: string, entry: string) => Promise<string>, logger?: Pick<FileLogger, "warn">) {
  const stages = new Set<string>();
  return {
    async hook(checkout: string, entry: Entry) {
      const source = join(checkout, entry.workspace);
      try {
        if (!(await stat(join(source, "src"))).isDirectory()) return;
        await readSource(source, entry);
      } catch { return; }
      return async () => {
        const stage = await mkdtemp(join(tmpdir(), "pi-chat-rebuild-"));
        stages.add(stage);
        try {
          const directory = join(stage, entry.workspace);
          await mkdir(join(stage, "plugins"));
          // Compile a private copy of the selected source. Never clean the checkout's dist or the live desktop snapshot.
          await cp(source, directory, { recursive: true, filter: path => !["dist", "node_modules", ".git"].includes(basename(path)) });
          await Promise.all(["config", "scripts", "node_modules"].map(name => symlink(join(checkout, name), join(stage, name), "dir")));
          await symlink(join(source, "node_modules"), join(directory, "node_modules"), "dir");
          const { hostEntry, webEntry } = await readSource(directory, entry);
          await rebuildPlugin(directory, logger);
          const webBuild = webEntry && await buildWeb(directory, webEntry);
          const host = await import(pathToFileURL(join(directory, hostEntry)).href) as Partial<HostPluginModule>;
          if (typeof host.createPlugin !== "function") throw new Error("Missing host plugin factory.");
          return { host: { createPlugin: host.createPlugin }, webBuild };
        } catch (error) {
          logger?.warn("plugin.bundleFailed", { id: entry.id, message: error instanceof Error ? error.message : String(error) });
          await rm(stage, { recursive: true, force: true });
          stages.delete(stage);
          throw error;
        }
      };
    },
    async close() { await Promise.all([...stages].map(stage => rm(stage, { recursive: true, force: true }))); },
  };
}
