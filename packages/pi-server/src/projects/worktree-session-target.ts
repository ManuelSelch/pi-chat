import { stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { validateProjectPath } from "./project-path.js";
import { WorktreeDiscovery } from "./worktree-discovery.js";

export async function resolveWorktreeSessionTarget(cwd: string, path: string): Promise<string> {
  const input = path.trim().replace(/^@/, "");
  if (!input) throw new Error("Specify an existing worktree path.");
  const source = await validateProjectPath(cwd);
  const target = await validateProjectPath(input.startsWith("~/") ? input : resolve(source, input));
  const within = relative(target, source);
  if (!within || (!isAbsolute(within) && within !== ".." && !within.startsWith(`..${sep}`)))
    throw new Error("That worktree already contains the current session's working directory.");
  const discovery = new WorktreeDiscovery();
  // A stale registration alone must not admit a plain folder at the same path.
  const gitLink = await stat(join(target, ".git")).catch(() => undefined);
  const [repository, destination] = await Promise.all([discovery.forDirectory(source), discovery.forDirectory(target)]);
  if (!gitLink?.isFile() || !repository || destination?.repositoryPath !== repository.repositoryPath
    || !repository.worktrees.some(worktree => worktree.path === target && !worktree.primary))
    throw new Error("Choose the root of an existing linked worktree of this repository.");
  return target;
}
