import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
const exec = promisify(execFile);
export const sessionExecutable = fileURLToPath(new URL("./terminal-session", import.meta.url));
type Identity = { stamp: string; state: string };
const pause = () => new Promise(resolve => setTimeout(resolve, 25));

async function processes(): Promise<Map<number, Identity>> {
  const { stdout } = await exec("ps", ["-axo", "pid=,stat=,lstart="], { timeout: 2000, maxBuffer: 8 * 1024 * 1024 });
  const result = new Map<number, Identity>();
  for (const line of stdout.split("\n")) {
    const match = /^\s*(\d+)\s+(\S+)\s+(\S.*)$/.exec(line);
    if (match) result.set(Number(match[1]), { state: match[2]!, stamp: match[3]! });
  }
  return result;
}

/** A live session-leader anchor, never historical TTY/PGID authorization. */
export class ProcessTree {
  private rootStamp: string | null = null;
  constructor(private readonly root: number) {}
  async capture(): Promise<void> {
    const root = (await processes()).get(this.root);
    if (!root || root.state.startsWith("Z")) throw new Error("Terminal session supervisor exited unexpectedly.");
    if (this.rootStamp && root.stamp !== this.rootStamp) throw new Error("Terminal session supervisor was replaced.");
    this.rootStamp = root.stamp;
  }
  private async members() {
    const all = await processes();
    const root = all.get(this.root);
    if (!root || root.state.startsWith("Z") || root.stamp !== this.rootStamp) throw new Error("Terminal session ownership anchor is unavailable.");
    const { stdout } = await exec(sessionExecutable, ["--members", String(this.root), ...[...all.keys()].map(String)], { timeout: 2000, maxBuffer: 8 * 1024 * 1024 });
    return new Map(stdout.trim().split(/\s+/).filter(Boolean).map(pid => [Number(pid), all.get(Number(pid))!]));
  }
  private signal(pid: number, entry: Identity, signal: NodeJS.Signals) {
    if (entry.state.startsWith("Z")) return;
    try { process.kill(pid, signal); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error; }
  }
  async stop(): Promise<void> {
    const deadline = Date.now() + 2000;
    let frozen = new Map<number, Identity>();
    while (Date.now() < deadline) {
      frozen = await this.members();
      if ([...frozen.values()].every(entry => entry.state.startsWith("T") || entry.state.startsWith("Z"))) break;
      for (const [pid, entry] of frozen) this.signal(pid, entry, "SIGSTOP");
      await pause();
    }
    if (![...frozen.values()].every(entry => entry.state.startsWith("T") || entry.state.startsWith("Z"))) throw new Error("Could not quiesce terminal session.");
    // No frozen member can fork. Recheck identities and keep the supervisor/SID
    // anchor until the final signal; group or TTY number reuse is irrelevant.
    const current = await processes();
    const ordered = [...frozen].sort(([a], [b]) => Number(a === this.root) - Number(b === this.root));
    for (const [pid, entry] of ordered) {
      if (current.get(pid)?.stamp !== entry.stamp) continue;
      this.signal(pid, entry, "SIGKILL");
    }
    const until = Date.now() + 1500;
    while (Date.now() < until) {
      const remaining = await processes();
      if (![...frozen].some(([pid, entry]) => remaining.get(pid)?.stamp === entry.stamp && !remaining.get(pid)!.state.startsWith("Z"))) return;
      await pause();
    }
    throw new Error("Terminal session processes did not exit.");
  }
}
