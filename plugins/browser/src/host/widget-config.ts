import { execFile } from "node:child_process";
import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const exec = promisify(execFile);
const definition = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  name: z.string().trim().min(1).max(80),
  command: z.string().trim().min(1).max(4096),
  cwd: z.string().min(1).max(1024).default("."),
  port: z.union([z.literal("auto"), z.number().int().min(1024).max(65535)]).default("auto"),
  path: z.string().max(2048).regex(/^\/(?![\\/])[^\\\s#]*$/).default("/"),
}).strict();
const config = z.record(z.string(), z.array(definition).max(100)
  .refine(items => new Set(items.map(item => item.id)).size === items.length, "Duplicate widget IDs"));
export type WidgetDefinition = z.infer<typeof definition>;

export async function readWidgets(file: string, repository: string) {
  const text = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "{}";
    throw error;
  });
  const projects = config.parse(JSON.parse(text));
  return Object.hasOwn(projects, repository) ? projects[repository]! : [];
}

export async function checkoutIdentity(cwd: string) {
  const { stdout } = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel"], { cwd, timeout: 5000 });
  const parts = stdout.trimEnd().split("\n");
  if (parts.length !== 2 || parts.some(part => !isAbsolute(part))) throw new Error("Unavailable checkout");
  const [repository, worktree] = await Promise.all(parts.map(part => realpath(part)));
  return { repository: repository!, worktree: worktree! };
}

function within(root: string, path: string) {
  const child = relative(root, path);
  return !isAbsolute(child) && child !== ".." && !child.startsWith(`..${sep}`);
}

export async function widgetDirectory(worktree: string, cwd: string) {
  const message = "Choose an existing launch directory inside the worktree.";
  const candidate = resolve(worktree, cwd);
  if (isAbsolute(cwd) || !within(worktree, candidate)) throw new Error(message);
  const normalized = await realpath(candidate).catch(() => { throw new Error(message); });
  if (!within(worktree, normalized) || !(await stat(normalized)).isDirectory()) throw new Error(message);
  return normalized;
}
