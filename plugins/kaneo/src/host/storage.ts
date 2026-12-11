import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, realpath, rename, writeFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { KaneoFailure } from "./errors.js";
const exec = promisify(execFile);
const savedSchema = z.record(z.string(), z.object({ workspaceId: z.string(), projectId: z.string() }).strict());
export type SavedMapping = { workspaceId: string; projectId: string };
const queues = new Map<string, Promise<unknown>>();
export async function repositoryIdentity(projectPath: string): Promise<string> {
  try {
    const { stdout } = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: projectPath, timeout: 10_000, maxBuffer: 1024 * 1024 });
    return await realpath(stdout.trim());
  } catch { throw new KaneoFailure("not-git", "The current session must use an accessible Git repository to map a Kaneo project."); }
}
export function createStorage(file: string) {
  const path = resolve(file);
  async function read() {
    try { return savedSchema.parse(JSON.parse(await readFile(path, "utf8"))); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw new KaneoFailure("storage", "Kaneo mapping storage could not be read. Check the server storage file and permissions.");
    }
  }
  return {
    async get(key: string) { await queues.get(path); return (await read())[key] ?? null; },
    async save(key: string, value: SavedMapping) {
      const operation = (queues.get(path) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const temporary = `${path}.${randomUUID()}.tmp`;
        try {
          const data = await read();
          data[key] = value;
          await mkdir(dirname(path), { recursive: true, mode: 0o700 });
          await writeFile(temporary, JSON.stringify(data), { mode: 0o600, flag: "wx" });
          await rename(temporary, path);
        } catch { throw new KaneoFailure("storage", "Kaneo mapping could not be saved. Check server storage permissions, then Retry."); }
        finally { await rm(temporary, { force: true }).catch(() => {}); }
      });
      queues.set(path, operation);
      try { await operation; }
      finally { if (queues.get(path) === operation) queues.delete(path); }
    },
  };
}
