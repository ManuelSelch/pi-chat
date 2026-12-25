import { spawn } from "node:child_process";
import type { FileLogger } from "@manuelselch/pi-server";

export function hasPluginBuildScript(manifest: unknown): boolean {
  if (typeof manifest !== "object" || !manifest || !("scripts" in manifest)) return false;
  const scripts = manifest.scripts;
  return !!scripts && typeof scripts === "object" && "build" in scripts && typeof scripts.build === "string" && !!scripts.build.trim();
}

/** The package directory comes from the host catalog, never from a client or chat session. */
export function rebuildPlugin(directory: string, logger?: Pick<FileLogger, "warn">): Promise<void> {
  const npm = process.env.npm_execpath;
  const group = process.platform !== "win32";
  const args = ["--prefix", directory, "run", "build"];
  const child = spawn(npm ? process.execPath : "npm", npm ? [npm, ...args] : args, {
    cwd: directory, detached: group, stdio: ["ignore", "pipe", "pipe"],
  });
  return new Promise((resolve, reject) => {
    let output = "";
    let timedOut = false;
    let spawnError: Error | undefined;
    const collect = (chunk: string) => { output = (output + chunk).slice(-4096); };
    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);
    child.once("error", error => { spawnError = error; });
    const timer = setTimeout(() => {
      timedOut = true;
      if (!child.pid) return;
      if (group) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { /* The group may have already exited. */ }
      } else child.kill("SIGKILL");
    }, 60_000);
    child.once("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0 && !timedOut && !spawnError) { resolve(); return; }
      const message = timedOut ? "Build timed out." : spawnError?.message ?? `Build exited with ${signal ?? code}.`;
      logger?.warn("plugin.rebuildFailed", { directory, message, output });
      reject(new Error(message));
    });
  });
}
