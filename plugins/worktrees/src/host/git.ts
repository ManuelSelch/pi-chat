import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

export class GitFailure extends Error {
  constructor(message: string, readonly kind: "branch-in-use" | "invalid-branch" | "workspace-unavailable" | "git-failed") {
    super(message);
  }
}

function run(cwd: string, args: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("git", ["-C", cwd, ...args], { encoding: "utf8" }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stderr: String(stderr) }));
      else resolve(String(stdout));
    });
  });
}

function classify(error: unknown): GitFailure {
  const stderr = String((error as { stderr?: string }).stderr ?? "");
  if (/already exists|already checked out/i.test(stderr)) return new GitFailure(stderr.trim(), "branch-in-use");
  if (/not a git repository|no such file or directory/i.test(stderr)) return new GitFailure(stderr.trim(), "workspace-unavailable");
  if (/is not a valid|invalid reference/i.test(stderr)) return new GitFailure(stderr.trim(), "invalid-branch");
  return new GitFailure(error instanceof Error ? error.message : "Git command failed.", "git-failed");
}

/** Narrow Git port; the plugin owns worktree policy, not a second repository implementation. */
export interface WorktreesGit {
  context(projectPath: string): Promise<{ branches: string[]; currentBranch: string }>;
  add(projectPath: string, branch: string, base: string): Promise<{ path: string }>;
  primaryCheckout(projectPath: string): Promise<string>;
}

export function createWorktreesGit(): WorktreesGit {
  return {
    async context(projectPath) {
      try {
        const [branches, currentBranch] = await Promise.all([
          run(projectPath, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]),
          run(projectPath, ["rev-parse", "--abbrev-ref", "HEAD"]),
        ]);
        return {
          branches: branches.split("\n").map(line => line.trim()).filter(Boolean),
          currentBranch: currentBranch.trim(),
        };
      } catch (error) { throw classify(error); }
    },
    async primaryCheckout(projectPath) {
      try {
        // Git lists the primary checkout first. NUL fields preserve spaces/newlines in paths.
        const fields = (await run(projectPath, ["worktree", "list", "--porcelain", "-z"])).split("\0");
        const first = fields[0];
        if (!first?.startsWith("worktree ") || fields.slice(1, fields.indexOf("")).includes("bare")) throw new GitFailure("The primary checkout is unavailable.", "workspace-unavailable");
        return first.slice("worktree ".length);
      } catch (error) {
        if (error instanceof GitFailure) throw error;
        throw classify(error);
      }
    },
    async add(projectPath, branch, base) {
      try {
        await run(projectPath, ["check-ref-format", "--branch", branch]);
        const commonDir = (await run(projectPath, ["rev-parse", "--path-format=absolute", "--git-common-dir"])).trim();
        const repository = dirname(commonDir);
        const target = join(dirname(repository), `${basename(repository)}-worktrees`, branch.replaceAll("/", "-"));
        await mkdir(dirname(target), { recursive: true });
        await run(repository, ["worktree", "add", "-b", branch, target, base]);
        return { path: target };
      } catch (error) { throw classify(error); }
    },
  };
}
