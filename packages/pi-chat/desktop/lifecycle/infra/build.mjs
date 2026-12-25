import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const [checkout, destination, npmCli, previous, mode] = process.argv.slice(2);
if (mode !== undefined && mode !== "--web-only") throw new Error("Unknown desktop build mode.");
if (![checkout, destination, npmCli].every(path => path && isAbsolute(path)))
  throw new Error("Expected absolute checkout, destination and npm CLI paths.");

function run(file, args, cwd, capture = false) {
  const result = spawnSync(file, args, {
    cwd, stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, PATH: `${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin` },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${file} ${args[0]} failed (${result.status ?? result.signal}).`);
  return result.stdout;
}

// Copy the current working tree, including uncommitted changes. Never build
// against the dependencies or emitted files of the live server.
const paths = new Set(run("/usr/bin/git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], checkout, true).split("\0"));
mkdirSync(destination, { mode: 0o700 });
for (const path of paths) {
  if (!path) continue;
  const source = join(checkout, path);
  const target = join(destination, path);
  let stat;
  try { stat = lstatSync(source); }
  catch (error) { if (error.code === "ENOENT") continue; throw error; }
  if (!stat.isFile() && !stat.isSymbolicLink()) continue;
  mkdirSync(dirname(target), { recursive: true });
  if (stat.isSymbolicLink()) {
    const link = readlinkSync(source);
    const targetPath = relative(checkout, resolve(dirname(source), link));
    if (isAbsolute(link) || targetPath === ".." || targetPath.startsWith(`..${sep}`))
      throw new Error(`Cannot snapshot a link outside the checkout: ${path}`);
    symlinkSync(link, target);
  } else copyFileSync(source, target);
}
// APFS clones keep unchanged dependencies private to each build at low cost.
const manifests = [...paths].filter(path => /(^|\/)package\.json$/.test(path) && existsSync(join(destination, path)));
const same = path => existsSync(join(previous, path)) && readFileSync(join(destination, path)).equals(readFileSync(join(previous, path)));
const modules = manifests.map(path => join(dirname(path), "node_modules"));
let cloned = false;
if (previous && existsSync(join(previous, "node_modules")) && same("package-lock.json") && manifests.every(same)) {
  try {
    for (const path of modules) {
      if (existsSync(join(previous, path))) run("/bin/cp", ["-cR", join(previous, path), join(destination, path)], destination);
    }
    cloned = true;
  } catch {
    for (const path of modules) rmSync(join(destination, path), { recursive: true, force: true });
  }
}
if (!cloned) run(process.execPath, [npmCli, "ci", "--prefer-offline", "--no-audit", "--no-fund", "--ignore-scripts"], destination);
if (mode === "--web-only") {
  run(process.execPath, [npmCli, "run", "build:packages"], destination);
  run(process.execPath, [npmCli, "exec", "--no", "-w", "pi-chat", "--", "vite", "build"], destination);
} else {
  run(process.execPath, [npmCli, "run", "build"], destination);
}
