import { execFile } from "node:child_process";
import { inspectPush, push } from "./git-push.js";
import type { WorktreePushIdentity, WorktreePushInspection, WorktreePushValue } from "../contract.js";
import { access, mkdir, realpath } from "node:fs/promises";
import type { WorktreeIdentity, WorktreeInspection, WorktreeErrorCode } from "../contract.js";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

export class GitFailure extends Error {
  constructor(message: string, readonly kind: WorktreeErrorCode) {
    super(message);
  }
}

function run(cwd: string, args: readonly string[], timeout?: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("/usr/bin/git", ["-C", cwd, ...args], { encoding: "utf8", timeout }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stderr: String(stderr) }));
      else resolve(String(stdout));
    });
  });
}

function classify(error: unknown): GitFailure {
  if (error instanceof GitFailure) return error;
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
  inspect(projectPath: string): Promise<Omit<WorktreeInspection, "sessions" | "busy">>;
  inspectPush(projectPath: string): Promise<Omit<WorktreePushInspection, "busy">>;
  push(expected: WorktreePushIdentity, remote: string | undefined, setUpstream: boolean): Promise<WorktreePushValue>;
  merge(expected: WorktreeIdentity, sourceBranch: string): Promise<void>;
  remove(expected: WorktreeIdentity, discard: boolean): Promise<void>;
}

async function head(path: string): Promise<string> { return (await run(path, ["rev-parse", "HEAD"])).trim(); }

/** Pi writes these into a checkout when its agent directory lives there; they are not user edits. */
const PI_INFRASTRUCTURE = /(?:(^|\/)(\.pi-chat|\.pi-sessions|\.pi)\/)|(?:(^|\/)(auth\.json|models-store\.json)$)/;

function isInfrastructure(line: string): boolean {
  return line.startsWith("??") && PI_INFRASTRUCTURE.test(line.slice(3));
}

async function status(path: string): Promise<string[]> {
  const output = await run(path, ["status", "--porcelain=v1", "--untracked-files=all"]);
  return output.split("\n").filter(line => line.trim());
}

/** Pi's own metadata is not a user change and must not block or be discarded by a worktree operation. */
async function userChanges(path: string): Promise<string[]> {
  return (await status(path)).filter(line => !isInfrastructure(line));
}

async function infrastructureOnly(path: string): Promise<boolean> {
  const lines = await status(path);
  return lines.length > 0 && lines.every(isInfrastructure);
}

async function branch(path: string): Promise<string> {
  const name = (await run(path, ["symbolic-ref", "--quiet", "--short", "HEAD"]).catch(() => "")).trim();
  if (!name) throw new GitFailure("Lifecycle actions require an attached branch in both checkouts.", "workspace-unavailable");
  return name;
}

async function dirty(path: string): Promise<boolean> {
  if ((await userChanges(path)).length) return true;
  for (const marker of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer"]) {
    const location = (await run(path, ["rev-parse", "--path-format=absolute", "--git-path", marker])).trim();
    if (await access(location).then(() => true, () => false)) return true;
  }
  return false;
}

async function primaryCheckout(projectPath: string): Promise<string> {
  try {
    const fields = (await run(projectPath, ["worktree", "list", "--porcelain", "-z"])).split("\0");
    const first = fields[0];
    if (!first?.startsWith("worktree ") || fields.slice(1, fields.indexOf("")).includes("bare")) throw new GitFailure("The primary checkout is unavailable.", "workspace-unavailable");
    return await realpath(first.slice("worktree ".length));
  } catch (error) { throw classify(error); }
}

/** Validate the actual checkout, not just a path still listed in Git's metadata. */
export async function resolveWorktreeSessionTarget(cwd: string, path: string): Promise<string> {
  const input = path.trim().replace(/^@/, "");
  if (!input) throw new Error("Specify an existing worktree path.");
  const invalid = () => new Error("Choose the root of an existing linked worktree of this repository.");
  try {
    const target = await realpath(input.startsWith("~/") ? resolve(homedir(), input.slice(2)) : resolve(cwd, input));
    const describe = (directory: string) => run(directory, ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"], 2_000);
    const [sourceInfo, destinationInfo, listing] = await Promise.all([
      describe(cwd), describe(target), run(cwd, ["worktree", "list", "--porcelain", "-z"], 2_000),
    ]);
    const [sourceRoot, sourceRepository] = sourceInfo.trimEnd().split("\n");
    const [targetRoot, targetRepository] = destinationInfo.trimEnd().split("\n");
    const registered = listing.split("\0").filter(field => field.startsWith("worktree "));
    if (sourceRoot === targetRoot || targetRoot !== target || !sourceRepository || sourceRepository !== targetRepository
      || !registered.slice(1).includes(`worktree ${target}`)) throw invalid();
    return target;
  } catch { throw invalid(); }
}

/** Full refs disambiguate similarly named local and remote bases; no network fetch. */
export async function readLaunchContext(projectPath: string) {
  const repositoryPath = await primaryCheckout(projectPath);
  const [lines, origin, primary] = await Promise.all([
    run(repositoryPath, ["for-each-ref", "--format=%(refname)%09%(symref)", "refs/heads", "refs/remotes"], 5_000),
    run(repositoryPath, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"], 5_000).then(value => value.trim(), () => ""),
    run(repositoryPath, ["symbolic-ref", "--quiet", "HEAD"], 5_000).then(value => value.trim(), () => ""),
  ]);
  const refs = lines.trimEnd().split("\n").map(line => line.split("\t")).filter(([ref, symref]) => ref && !symref).map(([ref]) => ref!);
  const local = refs.filter(ref => ref.startsWith("refs/heads/"));
  const remote = refs.filter(ref => ref.startsWith("refs/remotes/"));
  const originLocal = origin.replace(/^refs\/remotes\/origin\//, "refs/heads/");
  const defaultBase = [originLocal, "refs/heads/main", "refs/heads/master", primary].find(ref => local.includes(ref)) ?? local[0] ?? remote[0] ?? "";
  return { repositoryName: basename(repositoryPath), repositoryPath, local, remote, defaultBase };
}

export function createWorktreesGit(): WorktreesGit {
  return {
    inspectPush,
    push,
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
    primaryCheckout,
    async inspect(projectPath) {
      try {
        const sourcePath = await realpath((await run(projectPath, ["rev-parse", "--show-toplevel"])).trim());
        const targetPath = await primaryCheckout(sourcePath);
        const [sourceHead, targetHead, sourceBranch, targetBranch, dirtySource, dirtyTarget] = await Promise.all([
          head(sourcePath), head(targetPath), branch(sourcePath), branch(targetPath), dirty(sourcePath), dirty(targetPath),
        ]);
        const merged = await run(targetPath, ["merge-base", "--is-ancestor", sourceHead, targetHead]).then(() => true, error => {
          if ((error as { code?: number }).code === 1) return false;
          throw error;
        });
        const [commits, files] = await Promise.all([
          run(targetPath, ["rev-list", "--count", `${targetHead}..${sourceHead}`]),
          run(targetPath, ["diff", "--name-only", "-z", `${targetHead}...${sourceHead}`]),
        ]);
        return { primary: sourcePath === targetPath, sourceBranch, targetBranch, commits: Number(commits.trim()), files: files.split("\0").filter(Boolean).length, dirtySource, dirtyTarget, merged,
          expected: { sourcePath, sourceHead, targetPath, targetBranch, targetHead } };
      } catch (error) { throw classify(error); }
    },
    async merge(expected, sourceBranch) {
      try {
        const subject = `Merge ${sourceBranch} into ${expected.targetBranch}`;
        await run(expected.targetPath, ["merge", "--no-edit", "--no-autostash", "-m", subject, expected.sourceHead]);
      } catch (error) {
        const conflicts = await run(expected.targetPath, ["ls-files", "-u"]);
        const mergeHead = (await run(expected.targetPath, ["rev-parse", "--git-path", "MERGE_HEAD"])).trim();
        const inProgress = await access(join(expected.targetPath, mergeHead)).then(() => true, () => false);
        if (inProgress) {
          try { await run(expected.targetPath, ["merge", "--abort"]); }
          catch { throw new GitFailure("Merge failed and could not be aborted. Inspect the primary checkout before retrying.", "git-failed"); }
        }
        if (conflicts) throw new GitFailure("Merge conflicts were aborted. The target is unchanged; the worktree and sessions are kept.", "merge-conflict");
        throw classify(error);
      }
    },
    async remove(expected, discard) {
      try {
        // One force flag permits explicit dirty discard, never locked-worktree removal.
        await run(expected.targetPath, ["worktree", "remove", ...(discard ? ["--force"] : []), expected.sourcePath]);
      } catch (error) {
        // Git refuses a worktree that only carries Pi's own untracked metadata; that is not user work.
        if (!discard && await infrastructureOnly(expected.sourcePath).catch(() => false)) {
          try { await run(expected.targetPath, ["worktree", "remove", "--force", expected.sourcePath]); return; }
          catch (forced) { throw classify(forced); }
        }
        throw classify(error);
      }
    },
    async add(projectPath, branch, base) {
      try {
        await run(projectPath, ["check-ref-format", "--branch", branch]);
        if (base === "refs/heads/main") {
          await run(projectPath, ["show-ref", "--verify", "--quiet", base]).catch(error => {
            if ((error as { code?: unknown }).code === 1) throw new GitFailure("Local main was not found.", "invalid-branch");
            throw error;
          });
        }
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
