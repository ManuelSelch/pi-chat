import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPluginBuildLoader } from "../build-loader.js";
import { configuredHostPlugins } from "../local-sources.js";

let directory: string;
let builds: ReturnType<typeof createPluginBuildLoader>;
const manifest = {
  name: "rebuild-fixture", type: "module", scripts: { build: "node build.mjs" },
  piPlugin: { id: "fixture", name: "Fixture", description: "Fixture host", host: "./host" },
  exports: { "./host": { import: "./dist/host.js" } },
};
const host = `import { accessSync, constants, readFileSync } from "node:fs";
export function createPlugin() {
  accessSync(new URL("./label", import.meta.url), constants.X_OK);
  return { plugin: { id: readFileSync(new URL("./label", import.meta.url), "utf8") }, rpcContracts: [] };
}`;
beforeEach(async () => {
  builds = createPluginBuildLoader();
  directory = await mkdtemp(join(tmpdir(), "pi plugin rebuild "));
  await mkdir(join(directory, "dist"));
  await writeFile(join(directory, "package.json"), JSON.stringify(manifest));
  await writeFile(join(directory, "sources.json"), JSON.stringify(["."]));
  await writeFile(join(directory, "dist", "host.js"), host);
  await writeFile(join(directory, "dist", "label"), "old", { mode: 0o755 });
});
afterEach(async () => {
  await builds.close();
  await rm(directory, { recursive: true, force: true });
});

it.runIf(process.platform !== "win32")("runs only the configured package build and stages fresh executable artifacts", async () => {
  const discover = configuredHostPlugins(join(directory, "sources.json"), [], builds);
  const [entry] = await discover();
  const previous = await entry!.load();
  await writeFile(join(directory, "build.mjs"), `import { rmSync, mkdirSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true });
mkdirSync("dist");
writeFileSync("dist/host.js", ${JSON.stringify(host)});
writeFileSync("dist/label", "new", { mode: 0o755 });
`);

  await entry!.rebuild!();
  const next = await entry!.load(true);

  expect(Reflect.apply(previous.createPlugin, undefined, []).plugin.id).toBe("old");
  expect(Reflect.apply(next.createPlugin, undefined, []).plugin.id).toBe("new");
});

it("does not advertise a local package without a build script", async () => {
  await writeFile(join(directory, "package.json"), JSON.stringify({ ...manifest, scripts: {} }));

  const [entry] = await configuredHostPlugins(join(directory, "sources.json"), [], builds)();

  expect(entry?.rebuild).toBeUndefined();
});

it("can retry rebuilding after a failed build removes its output", async () => {
  const logger = { warn: vi.fn() };
  const [entry] = await configuredHostPlugins(join(directory, "sources.json"), [], builds, logger)();
  await writeFile(join(directory, "build.mjs"), `import { rmSync } from "node:fs";
rmSync("dist", { recursive: true });
console.error("fixture compiler failure");
process.exitCode = 1;
`);

  await expect(entry!.rebuild!()).rejects.toThrow("Build exited");
  expect(logger.warn).toHaveBeenCalledWith("plugin.rebuildFailed", expect.objectContaining({ output: expect.stringContaining("fixture compiler failure") }));

  await writeFile(join(directory, "build.mjs"), `import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("dist");
writeFileSync("dist/host.js", ${JSON.stringify(host)});
`);

  await entry!.rebuild!();
  expect(await entry!.load(true)).toHaveProperty("createPlugin");
});
