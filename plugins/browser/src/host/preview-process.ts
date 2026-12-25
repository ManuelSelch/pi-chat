import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

// A short early-exit window, not a check that a URL is listening or serves this process.
const earlyExitMs = 150;

function signalGroup(pid: number, signal: NodeJS.Signals | 0) {
  try { process.kill(-pid, signal); return "present"; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH" ? "gone" : "unknown"; }
}

async function waitForGroupExit(pid: number) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (signalGroup(pid, 0) === "gone") return true;
    await delay(25);
  }
  return signalGroup(pid, 0) === "gone";
}

async function stopGroup(pid: number) {
  const term = signalGroup(pid, "SIGTERM");
  if (term === "gone" || (term === "present" && await waitForGroupExit(pid))) return true;
  const kill = signalGroup(pid, "SIGKILL");
  return kill === "gone" || (kill === "present" && await waitForGroupExit(pid));
}

export function launchPreview(cwd: string, command: string, options?: { env: NodeJS.ProcessEnv; output: (text: string) => void }) {
  if (process.platform === "win32") throw new Error("Managed previews require POSIX process groups.");
  const child = spawn(command, { cwd, shell: true, detached: true, env: options?.env, stdio: options ? ["ignore", "pipe", "pipe"] : "ignore" });
  if (options) for (const stream of [child.stdout, child.stderr]) stream?.setEncoding("utf8").on("data", options.output);
  const exited = new Promise<void>(resolve => {
    child.once("exit", () => resolve());
    child.on("error", () => resolve());
  });
  const spawned = new Promise<boolean>(resolve => {
    child.once("spawn", () => resolve(true));
    void exited.then(() => resolve(false));
  });
  const started = spawned.then(ok => ok && Promise.race([exited.then(() => false), delay(earlyExitMs, true)]));
  let stopping: Promise<boolean> | undefined;
  return {
    pid: child.pid,
    started,
    exited,
    stop() {
      if (!child.pid) return Promise.resolve(true);
      return stopping ??= stopGroup(child.pid).then(confirmed => {
        if (!confirmed) stopping = undefined;
        return confirmed;
      });
    },
  };
}
