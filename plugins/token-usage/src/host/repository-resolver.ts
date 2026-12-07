import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { promisify } from "node:util";
import type { StatsIndex } from "../vendor/pi-stats/types.js";

const exec = promisify(execFile);
const GIT_TIMEOUT_MS = 1_500;
const MAX_BUFFER = 1024 * 1024;
const CONCURRENCY = 16;
const WORKTREES_SEGMENT = "/.worktrees/";

/** Resolves a directory to its Git repository root, or null outside a repository. */
export interface RepositoryLookup {
  repositoryRoot(cwd: string): Promise<string | null>;
}

export type GitCommand = (command: string, args: string[]) => Promise<string>;

const runGit: GitCommand = async (command, args) => (await exec(command, args, { timeout: GIT_TIMEOUT_MS, maxBuffer: MAX_BUFFER })).stdout;

/**
 * `git rev-parse --git-common-dir` resolves to the main checkout for every linked
 * worktree and subdirectory. Results are cached for the process; failures return null.
 */
export function createRepositoryResolver(run: GitCommand = runGit): RepositoryLookup {
  const cache = new Map<string, Promise<string | null>>();
  return {
    repositoryRoot(cwd: string): Promise<string | null> {
      if (!cwd) return Promise.resolve(null);
      const existing = cache.get(cwd);
      if (existing) return existing;
      const task = resolveRepository(cwd, run).catch(() => null);
      cache.set(cwd, task);
      return task;
    },
  };
}

async function resolveRepository(cwd: string, run: GitCommand): Promise<string | null> {
  const commonDir = resolve(cwd, (await run("git", ["-C", cwd, "rev-parse", "--git-common-dir"])).trim());
  const repositoryPath = basename(commonDir) === ".git" ? dirname(commonDir) : commonDir;
  return realpath(repositoryPath).catch(() => repositoryPath);
}

/** The `<name>` in `…/.worktrees/<name>/…`, used to group a checkout that no longer exists. */
function worktreeName(cwd: string): string | null {
  const normalized = cwd.replaceAll("\\", "/");
  const marker = normalized.indexOf(WORKTREES_SEGMENT);
  if (marker === -1) return null;
  const rest = normalized.slice(marker + WORKTREES_SEGMENT.length);
  const name = rest.split("/")[0];
  return name || null;
}

function worktreeGroup(cwd: string): string {
  const normalized = cwd.replaceAll("\\", "/");
  const marker = normalized.indexOf(WORKTREES_SEGMENT);
  return marker === -1 ? cwd : normalized.slice(0, marker + WORKTREES_SEGMENT.length + (worktreeName(cwd)?.length ?? 0));
}

async function mapWithLimit<T>(items: readonly T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      await worker(items[index]!);
    }
  }));
}

/**
 * Project key for every session cwd: the Git repository root when resolvable, otherwise a
 * deleted worktree is merged into a live repository of the same name when that name is
 * unambiguous, or into its `…/.worktrees/<name>` group. Everything else keeps its own path.
 */
export async function projectKeysByCwd(index: StatsIndex, lookup: RepositoryLookup): Promise<Map<string, string>> {
  const cwds = [...new Set(index.sessions.map((session) => session.cwd).filter((cwd) => cwd.length > 0))];
  const resolved = new Map<string, string>();
  const unresolved: string[] = [];
  await mapWithLimit(cwds, CONCURRENCY, async (cwd) => {
    const root = await lookup.repositoryRoot(cwd);
    if (root) resolved.set(cwd, root);
    else unresolved.push(cwd);
  });

  const byName = new Map<string, string | null>();
  for (const root of new Set(resolved.values())) {
    const name = basename(root);
    byName.set(name, byName.has(name) ? null : root);
  }

  for (const cwd of unresolved) {
    const name = worktreeName(cwd);
    const known = name ? byName.get(name) : undefined;
    resolved.set(cwd, known ?? (name ? worktreeGroup(cwd) : cwd));
  }
  return resolved;
}
