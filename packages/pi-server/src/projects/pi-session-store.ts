import { existsSync } from "node:fs";
import { open, readdir, realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { PersistedSessionRecord, ProjectSessionLister } from "./catalogue-types.js";
import { SessionIndex } from "./session-index.js";

/** Persistence-specific access to Pi session files. */
export class PiSessionStore implements ProjectSessionLister {
  private readonly index: SessionIndex;
  constructor(private readonly sessionsRoot = resolve(getAgentDir(), "sessions"), index?: SessionIndex) {
    this.index = index ?? new SessionIndex(resolve(getAgentDir(), "pi-chat", "projects.json.session-index.json"));
  }

  /** Discover session files the same way Pi stores them: one directory per
   *  project below the sessions root, each holding `.jsonl` transcripts. */
  async discover(): Promise<string[]> {
    let directories: string[];
    try {
      directories = (await readdir(this.sessionsRoot, { withFileTypes: true }))
        .filter(entry => entry.isDirectory() || entry.isSymbolicLink())
        .map(entry => join(this.sessionsRoot, entry.name));
    } catch { return []; }
    const files = await Promise.all(directories.map(async directory => {
      try { return (await readdir(directory)).filter(file => file.endsWith(".jsonl")).map(file => join(directory, file)); }
      catch { return []; }
    }));
    return files.flat();
  }

  async listAll(): Promise<PersistedSessionRecord[]> {
    const { records } = await this.index.readAll(await this.discover());
    return [...records.values()].sort((a, b) => b.modified.getTime() - a.modified.getTime());
  }

  async validatePath(sessionPath: string): Promise<string> {
    const target = resolve(sessionPath);
    if (!target.endsWith(".jsonl")) {
      throw new Error("Refusing a path outside the Pi session folder.");
    }
    if (!existsSync(target)) throw new Error("That session file no longer exists.");
    const [canonical, root] = await Promise.all([realpath(target), realpath(this.sessionsRoot).catch(() => { throw new Error("Refusing a path outside the Pi session folder."); })]);
    if (!canonical.startsWith(root + sep) || !canonical.endsWith(".jsonl")) {
      throw new Error("Refusing a path outside the Pi session folder.");
    }
    return canonical;
  }

  async describe(sessionPath: string): Promise<{ path: string; id: string; cwd: string }> {
    const path = await this.validatePath(sessionPath);
    const file = await open(path, "r");
    try {
      // Only the header is needed. Do not read a potentially huge transcript.
      const buffer = Buffer.alloc(64 * 1024);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      const header = JSON.parse(buffer.toString("utf8", 0, bytesRead).split("\n")[0]!);
      if (header.type !== "session" || typeof header.id !== "string" || !header.id || typeof header.cwd !== "string" || !header.cwd) {
        throw new Error("Invalid session header.");
      }
      return { path, id: header.id, cwd: resolve(header.cwd) };
    } catch (error) { throw new Error("That file has no valid Pi session header.", { cause: error }); }
    finally { await file.close(); }
  }
}

export { readLatestSessionNameInfo, scanSessionNameInfo } from "./session-transcript.js";
