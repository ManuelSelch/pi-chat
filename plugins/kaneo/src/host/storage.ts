import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, realpath, rename, writeFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { KaneoFailure } from "./errors.js";
import { kaneoWorktreeSchema } from "../contract.js";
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
export async function canonicalLinkedCheckout(projectPath: string, commonDir: string): Promise<string | null> {
  try {
    const path = await realpath(projectPath);
    const { stdout } = await exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir", "--absolute-git-dir"], { cwd: path, timeout: 5_000 });
    const [root, common, checkout] = stdout.trimEnd().split("\n");
    if (root !== path || !common || !checkout) return null;
    const [canonicalCommon, canonicalCheckout] = await Promise.all([realpath(common), realpath(checkout)]);
    return canonicalCommon === commonDir && canonicalCheckout !== canonicalCommon ? path : null;
  } catch { return null; }
}

export function createStorage(file: string) { return records(file, savedSchema, "mapping"); }
export function createWorktreeStorage(file: string) { return records(file, z.record(z.string(), kaneoWorktreeSchema), "worktree link"); }

function records<T>(file: string, schema: z.ZodType<Record<string, T>>, label: string) {
  const path = resolve(file);
  async function read(): Promise<Record<string, T>> {
    try { return schema.parse(JSON.parse(await readFile(path, "utf8"))); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw new KaneoFailure("storage", `Kaneo ${label} storage could not be read. Check the server storage file and permissions.`);
    }
  }
  return {
    async get(key: string) { await queues.get(path); return (await read())[key] ?? null; },
    async save(key: string, value: T, allow?: (existing: T) => Promise<boolean>) {
      const operation = (queues.get(path) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const temporary = `${path}.${randomUUID()}.tmp`;
        try {
          const data = await read();
          const existing = data[key];
          if (existing && allow && !await allow(existing)) throw new KaneoFailure("already-linked", "This task already has a linked worktree. Reopen the task to use it.");
          data[key] = value;
          await mkdir(dirname(path), { recursive: true, mode: 0o700 });
          await writeFile(temporary, JSON.stringify(data), { mode: 0o600, flag: "wx" });
          await rename(temporary, path);
        } catch (error) {
          if (error instanceof KaneoFailure) throw error;
          throw new KaneoFailure("storage", `Kaneo ${label} could not be saved. Check server storage permissions, then Retry.`);
        }
        finally { await rm(temporary, { force: true }).catch(() => {}); }
      });
      queues.set(path, operation);
      try { await operation; }
      finally { if (queues.get(path) === operation) queues.delete(path); }
    },
  };
}
