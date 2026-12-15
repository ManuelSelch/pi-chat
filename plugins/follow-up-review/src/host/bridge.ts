import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { batch, cards, type Batch, type Card } from "../contract.js";

export interface ReviewBridge {
  prepare(path: string, signal: AbortSignal): Promise<Batch>;
  submit(batch: Batch, signal: AbortSignal): Promise<Card[]>;
}

function run(args: string[], input: string | undefined, signal: AbortSignal): Promise<unknown> {
  const script = process.env.PI_FOLLOW_UP_REVIEW_BRIDGE
    || join(process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent"), "scripts", "worktree-analysis", "plugin_review.py");
  if (!isAbsolute(script)) return Promise.reject(new Error("Expected an absolute review bridge path."));
  return new Promise((resolve, reject) => {
    const child = execFile("python3", [script, ...args], { signal, timeout: 180_000, maxBuffer: 2_000_000 },
      (error, stdout) => {
        if (error) { reject(new Error("Local review bridge failed.")); return; }
        try { resolve(JSON.parse(stdout)); }
        catch { reject(new Error("Local review bridge returned invalid data.")); }
      });
    child.stdin?.on("error", () => { /* Completion is reported by execFile. */ });
    child.stdin?.end(input);
  });
}

export const localBridge: ReviewBridge = {
  async prepare(path, signal) { return batch.parse(await run(["prepare", "--", path], undefined, signal)); },
  async submit(frozen, signal) { return cards.parse(await run(["submit-approved"], JSON.stringify(frozen), signal)); },
};
